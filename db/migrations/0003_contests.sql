-- 마이그레이션 0003: 대회, 자료, 문항과 출제 규칙(PLAN 7.2절)
-- 적용 방법: Supabase 대시보드의 SQL Editor에 이 파일 전체를 붙여 넣고 한 번 실행한다.
--   Windows PowerShell 5.1에서 복사할 때는 -Encoding UTF8을 붙인다(PLAN 7.1절의 SQL 복사 명령 메모).
-- 기준 문서: docs/DESIGN.md 4장(접근 제한), 5.2~5.4절(테이블, 트리거, 함수), 5.2절의 대회 단계와 정규화
-- 이 파일 하나로 끝나며 한 트랜잭션에서 실행된다(중간에 오류가 나면 아무것도 만들어지지 않는다).

-- ① 도우미 함수 --------------------------------------------------------------
-- 제한 시간과 정답 공개 지연(종료 시각에 더하는 값)은 같은 5분이라 하나로 둔다(DESIGN 5.2절).
create function public.qz_time_limit()
returns interval
language sql
immutable
set search_path = public, pg_temp
as $$ select interval '5 minutes' $$;

-- 양끝의 공백류를 자른다. 공백류는 자바스크립트 \s와 같은 집합을 직접 적는다(DESIGN 5.2절).
-- Postgres의 \s와 btrim은 U+00A0, U+3000 같은 문자를 TypeScript와 다르게 처리할 수 있어 쓰지 않는다.
create function public.qz_trim(p_text text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select regexp_replace(
    coalesce(p_text, ''),
    '^[\t\n\v\f\r    -     　﻿]+|[\t\n\v\f\r    -     　﻿]+$',
    '',
    'g'
  )
$$;

-- 정규화: 양끝을 자르고 연속 공백(줄바꿈 포함)을 공백 하나로 접는다. TypeScript `정규화`와 같은 규칙이다(PRD D12).
create function public.qz_normalize(p_text text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select public.qz_trim(
    regexp_replace(
      coalesce(p_text, ''),
      '[\t\n\v\f\r    -     　﻿]+',
      ' ',
      'g'
    )
  )
$$;

-- 선택지 배열 검사: 길이 4, 모든 원소가 공백만이 아니고 200자 이하
create function public.qz_choices_ok(p_choices text[])
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_choices is not null
    and array_ndims(p_choices) = 1
    and array_length(p_choices, 1) = 4
    and not exists (
      select 1 from unnest(p_choices) as c
      where c is null or public.qz_normalize(c) = '' or char_length(c) > 200
    )
$$;

-- 대회 단계: 시각은 DB의 now()로만 판정한다(DESIGN 5.2절, 6절).
--   시작 전 upcoming / 진행 중 running(시작·종료 정각 포함) / 끝남 ended / 정답 공개 revealed(종료 + 5분 정각부터)
create function public.qz_contest_stage(p_starts timestamptz, p_ends timestamptz)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case
    when now() < p_starts then 'upcoming'
    when now() <= p_ends then 'running'
    when now() < p_ends + public.qz_time_limit() then 'ended'
    else 'revealed'
  end
$$;

-- ② 테이블 ---------------------------------------------------------------------
create table public.qz_contests (
  id         uuid primary key default gen_random_uuid(),
  -- 출제자. 프로필은 지울 수 없으므로 on delete restrict
  setter_id  uuid not null references public.qz_profiles (user_id) on delete restrict,
  title      text not null
    constraint qz_contests_title_chk check (
      char_length(title) between 1 and 100 and title = public.qz_trim(title)
    ),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  created_at timestamptz not null default now(),
  -- 대회 길이는 6분 이상 24시간 이하(공고 2.2절 3번)
  constraint qz_contests_length_chk check (
    ends_at - starts_at >= interval '6 minutes' and ends_at - starts_at <= interval '24 hours'
  )
);
create index qz_contests_setter_idx on public.qz_contests (setter_id);
comment on table public.qz_contests is '대회(공고 2.7.3항의 필수 테이블). 시작 뒤에는 트리거가 수정과 삭제를 거부한다';

-- 자료는 출제자 전용이라 대회 목록을 읽을 때 실수로 딸려 나가지 않도록 따로 둔다(PRD D15)
create table public.qz_contest_sources (
  contest_id  uuid primary key references public.qz_contests (id) on delete cascade,
  source_text text not null default ''
    constraint qz_contest_sources_len_chk check (char_length(source_text) <= 20000)
);
comment on table public.qz_contest_sources is '대회의 자료(출제자 전용, 공고 2.5절 4번). 추가한 테이블';

create table public.qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references public.qz_contests (id) on delete cascade,
  body            text not null
    constraint qz_questions_body_chk check (
      char_length(body) between 1 and 500 and body = public.qz_trim(body)
    ),
  -- 선택지 4개. 번호 1~4는 배열 순서(저장할 때의 순서)다
  choices         text[] not null
    constraint qz_questions_choices_chk check (public.qz_choices_ok(choices)),
  correct_choice  smallint not null
    constraint qz_questions_correct_chk check (correct_choice between 1 and 4),
  approved        boolean not null default false,
  criterion       text constraint qz_questions_criterion_len_chk check (char_length(criterion) <= 300),
  evidence        text constraint qz_questions_evidence_len_chk check (char_length(evidence) <= 1000),
  evidence_source text constraint qz_questions_evidence_source_len_chk check (char_length(evidence_source) <= 300),
  -- 같은 트랜잭션에서 여러 문항을 넣어도 만든 순서가 갈리도록 clock_timestamp()를 쓴다
  created_at      timestamptz not null default clock_timestamp()
);
create index qz_questions_contest_idx on public.qz_questions (contest_id, created_at, id);
comment on table public.qz_questions is '문항(공고 2.7.3항의 필수 테이블). criterion, evidence, evidence_source는 추가한 열(공고 2.5절 4번)';

-- ③ RLS와 권한 -------------------------------------------------------------------
-- 0001과 같다. RLS를 켜고 강제하며 정책은 만들지 않는다. 서버 코드(service_role)에는 읽기만 준다.
-- 쓰기는 아래 security definer 함수가 한다(DESIGN 4.2절).
alter table public.qz_contests enable row level security;
alter table public.qz_contests force row level security;
alter table public.qz_contest_sources enable row level security;
alter table public.qz_contest_sources force row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_questions force row level security;

revoke all on table public.qz_contests from public, anon, authenticated, service_role;
revoke all on table public.qz_contest_sources from public, anon, authenticated, service_role;
revoke all on table public.qz_questions from public, anon, authenticated, service_role;

-- service_role에 준 권한(읽기만): qz_contests, qz_contest_sources, qz_questions의 select
grant select on table public.qz_contests to service_role;
grant select on table public.qz_contest_sources to service_role;
grant select on table public.qz_questions to service_role;

-- ④ 승인 조건 검사(DESIGN 5.3절). 트리거와 qz_set_approval이 함께 쓴다 --------------------
-- 어긴 조건의 설명을 배열로 돌려준다. 비어 있으면 승인할 수 있는 문항이다.
-- 대회 자료는 qz_contest_sources에서 읽는다(승인 판정은 저장된 자료로 한다, DESIGN 9.2절).
create function public.qz_approval_violations(
  p_contest         uuid,
  p_body            text,
  p_choices         text[],
  p_criterion       text,
  p_evidence        text,
  p_evidence_source text
)
returns text[]
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_out     text[] := '{}';
  v_글      text;
  v_표현    text;
  v_최상급  boolean := false;
  v_근거    text := public.qz_normalize(p_evidence);
  v_자료    text;
begin
  -- 1. 본문이나 선택지에 최상급 표현이 있으면 판단 기준이 있어야 한다
  foreach v_글 in array array_prepend(coalesce(p_body, ''), coalesce(p_choices, '{}'::text[])) loop
    foreach v_표현 in array array['가장', '최초', '최고', '제일', '최대', '최소'] loop
      if position(v_표현 in coalesce(v_글, '')) > 0 then
        v_최상급 := true;
      end if;
    end loop;
  end loop;
  if v_최상급 and public.qz_normalize(p_criterion) = '' then
    v_out := v_out || '최상급 표현이 있어 판단 기준이 필요합니다'::text;
  end if;

  -- 2. 근거 문장이 비어 있지 않고, 정규화한 근거가 정규화한 자료 안에 있어야 한다
  if v_근거 = '' then
    v_out := v_out || '근거 문장이 비어 있습니다'::text;
  else
    select s.source_text into v_자료 from public.qz_contest_sources s where s.contest_id = p_contest;
    if v_자료 is null or position(v_근거 in public.qz_normalize(v_자료)) = 0 then
      v_out := v_out || '근거 문장이 자료에 없습니다'::text;
    end if;
  end if;

  -- 3. 근거의 출처가 비어 있지 않아야 한다
  if public.qz_normalize(p_evidence_source) = '' then
    v_out := v_out || '근거의 출처가 비어 있습니다'::text;
  end if;

  -- 4. 정규화한 선택지 4개가 서로 달라야 한다
  if p_choices is null or array_length(p_choices, 1) is distinct from 4 then
    v_out := v_out || '선택지는 4개여야 합니다'::text;
  elsif (select count(distinct public.qz_normalize(c)) from unnest(p_choices) as c) < 4 then
    v_out := v_out || '선택지 4개가 서로 달라야 합니다'::text;
  end if;

  return v_out;
end;
$$;

-- ⑤ 트리거 -------------------------------------------------------------------------
-- 함수를 거치지 않은 변경도 규칙을 어기지 못하게 막는다(DESIGN 5.3절).
-- 트리거 함수는 security definer로 두어 호출한 역할의 권한과 상관없이 대회를 읽는다.

-- 대회: 추가할 때 시작은 지금 이후, 시작한 뒤에는 수정·삭제 거부
create function public.qz_contests_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.starts_at <= now() then
      raise exception 'qz:막힘:시작 시각은 지금보다 뒤여야 합니다';
    end if;
    return new;
  end if;

  -- 수정과 삭제: 시작 시각이 되면 거부(제목, 시각, 삭제 모두)
  if now() >= old.starts_at then
    raise exception 'qz:막힘:대회가 시작되어 바꿀 수 없습니다';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;

  if new.id is distinct from old.id
     or new.setter_id is distinct from old.setter_id
     or new.created_at is distinct from old.created_at then
    raise exception 'qz:막힘:대회 번호, 출제자, 만든 시각은 바꿀 수 없습니다';
  end if;
  -- 시작 시각을 바꿀 때 과거로 옮기면 대회를 바로 시작시키는 우회가 된다
  if new.starts_at is distinct from old.starts_at and new.starts_at <= now() then
    raise exception 'qz:막힘:시작 시각은 지금보다 뒤여야 합니다';
  end if;
  return new;
end;
$$;

create trigger qz_contests_guard
  before insert or update or delete on public.qz_contests
  for each row execute function public.qz_contests_guard();

-- 자료: 시작한 뒤에는 거부. 승인한 문항의 근거 문장이 새 자료에 없으면 거부
create function public.qz_contest_sources_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest uuid := case when tg_op = 'DELETE' then old.contest_id else new.contest_id end;
  v_starts  timestamptz;
begin
  select c.starts_at into v_starts from public.qz_contests c where c.id = v_contest;
  if not found then
    -- 대회가 이미 지워지는 중이면 자료도 함께 지워지는 것(연쇄 삭제)이므로 허용한다.
    if tg_op = 'DELETE' then
      return old;
    end if;
    raise exception 'qz:막힘:대회를 찾을 수 없습니다';
  end if;

  if now() >= v_starts then
    raise exception 'qz:막힘:대회가 시작되어 자료를 바꿀 수 없습니다';
  end if;
  if tg_op = 'DELETE' then
    raise exception 'qz:막힘:자료는 지울 수 없습니다';
  end if;
  if tg_op = 'UPDATE' and new.contest_id is distinct from old.contest_id then
    raise exception 'qz:막힘:자료의 대회는 바꿀 수 없습니다';
  end if;

  if exists (
    select 1 from public.qz_questions q
    where q.contest_id = new.contest_id
      and q.approved
      and position(public.qz_normalize(q.evidence) in public.qz_normalize(new.source_text)) = 0
  ) then
    raise exception 'qz:막힘:승인한 문항의 근거 문장이 새 자료에 없습니다. 먼저 그 문항의 승인을 취소하세요';
  end if;
  return new;
end;
$$;

create trigger qz_contest_sources_guard
  before insert or update or delete on public.qz_contest_sources
  for each row execute function public.qz_contest_sources_guard();

-- 문항 1: 대회가 시작했으면 추가·수정·삭제 거부. 새 문항은 승인 상태로 넣을 수 없다
-- (트리거는 이름 순서로 돈다. t1이 t2보다 먼저라 시작 여부가 승인 조건보다 먼저 판정된다)
create function public.qz_questions_freeze()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest uuid := case when tg_op = 'DELETE' then old.contest_id else new.contest_id end;
  v_starts  timestamptz;
begin
  select c.starts_at into v_starts from public.qz_contests c where c.id = v_contest;
  if not found then
    -- 대회가 이미 지워지는 중이면 문항도 함께 지워지는 것(연쇄 삭제)이므로 허용한다.
    if tg_op = 'DELETE' then
      return old;
    end if;
    raise exception 'qz:막힘:대회를 찾을 수 없습니다';
  end if;

  if now() >= v_starts then
    raise exception 'qz:막힘:대회가 시작되어 문항을 바꿀 수 없습니다';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'UPDATE' and (new.contest_id is distinct from old.contest_id or new.id is distinct from old.id) then
    raise exception 'qz:막힘:문항의 번호와 대회는 바꿀 수 없습니다';
  end if;
  if tg_op = 'INSERT' and new.approved then
    raise exception 'qz:막힘:새 문항은 초안으로만 저장할 수 있습니다';
  end if;
  return new;
end;
$$;

create trigger qz_questions_t1_freeze
  before insert or update or delete on public.qz_questions
  for each row execute function public.qz_questions_freeze();

-- 문항 2: 승인 상태가 되는 행은 승인 조건 4가지를 모두 검사한다(내용을 고친 승인 문항도 다시 검사)
create function public.qz_questions_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_어김 text[];
begin
  if new.approved then
    v_어김 := public.qz_approval_violations(
      new.contest_id, new.body, new.choices, new.criterion, new.evidence, new.evidence_source
    );
    if coalesce(array_length(v_어김, 1), 0) > 0 then
      raise exception 'qz:막힘:%', array_to_string(v_어김, ', ');
    end if;
  end if;
  return new;
end;
$$;

create trigger qz_questions_t2_approval
  before insert or update on public.qz_questions
  for each row execute function public.qz_questions_approval();

-- 트리거 함수는 직접 부를 수 없게 실행 권한을 회수한다(트리거로 도는 데는 실행 권한이 필요 없다).
revoke execute on function public.qz_contests_guard() from public, anon, authenticated, service_role;
revoke execute on function public.qz_contest_sources_guard() from public, anon, authenticated, service_role;
revoke execute on function public.qz_questions_freeze() from public, anon, authenticated, service_role;
revoke execute on function public.qz_questions_approval() from public, anon, authenticated, service_role;

-- ⑥ 안쪽 도우미: 출제자와 대회 소유 확인 -------------------------------------------------
-- 역할 확인 → 대회가 있는지 → 소유자인지 → (요청하면) 시작 전인지 순으로 확인하고, 대회 행을 잠근다.
-- 다른 함수들은 항상 대회를 먼저 잠그고 문항을 잠가서 잠금 순서가 뒤바뀌어 서로 기다리는 일이 없게 한다.
create function public.qz_lock_owned_contest(p_setter uuid, p_contest uuid, p_before_start boolean)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner  uuid;
  v_starts timestamptz;
begin
  if p_setter is null then
    raise exception 'qz:막힘:로그인이 필요합니다';
  end if;
  if not exists (select 1 from public.qz_profiles p where p.user_id = p_setter and p.role = 'setter') then
    raise exception 'qz:막힘:출제자만 할 수 있습니다';
  end if;
  if p_contest is null then
    raise exception 'qz:막힘:대회를 찾을 수 없습니다';
  end if;
  select c.setter_id, c.starts_at into v_owner, v_starts
    from public.qz_contests c where c.id = p_contest for update;
  if not found then
    raise exception 'qz:막힘:대회를 찾을 수 없습니다';
  end if;
  if v_owner <> p_setter then
    raise exception 'qz:막힘:자기 대회만 바꿀 수 있습니다';
  end if;
  if p_before_start and now() >= v_starts then
    raise exception 'qz:막힘:대회가 시작되어 바꿀 수 없습니다';
  end if;
  return v_starts;
end;
$$;

-- 대회 입력 검사(개최와 수정이 함께 씀). 앞뒤 공백을 자른 제목을 돌려준다.
create function public.qz_validate_contest_input(p_title text, p_starts timestamptz, p_ends timestamptz)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_title text := public.qz_trim(p_title);
begin
  if char_length(v_title) < 1 or char_length(v_title) > 100 then
    raise exception 'qz:막힘:입력을 확인하세요(대회 이름은 1~100자)';
  end if;
  if p_starts is null or p_ends is null then
    raise exception 'qz:막힘:입력을 확인하세요(시작 시각, 종료 시각)';
  end if;
  if p_ends <= p_starts then
    raise exception 'qz:막힘:종료 시각은 시작 시각보다 뒤여야 합니다';
  end if;
  if p_ends - p_starts < interval '6 minutes' then
    raise exception 'qz:막힘:대회 길이는 6분 이상이어야 합니다';
  end if;
  if p_ends - p_starts > interval '24 hours' then
    raise exception 'qz:막힘:대회 길이는 24시간 이하여야 합니다';
  end if;
  if p_starts <= now() then
    raise exception 'qz:막힘:시작 시각은 지금보다 뒤여야 합니다';
  end if;
  return v_title;
end;
$$;

revoke execute on function public.qz_lock_owned_contest(uuid, uuid, boolean) from public, anon, authenticated, service_role;
revoke execute on function public.qz_validate_contest_input(text, timestamptz, timestamptz) from public, anon, authenticated, service_role;

-- ⑦ 서버 코드가 부르는 함수 ------------------------------------------------------------
-- 모든 함수는 첫 인자로 호출한 사용자의 번호를 받는다(서버 코드가 세션에서 얻은 값). 역할과 소유자는 함수 안에서 다시 확인한다.

-- 대회 개최. 자료(선택)도 함께 만든다.
create function public.qz_create_contest(
  p_setter uuid,
  p_title  text,
  p_starts timestamptz,
  p_ends   timestamptz,
  p_source text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title  text;
  v_source text := coalesce(p_source, '');
  v_id     uuid;
begin
  if p_setter is null then
    raise exception 'qz:막힘:로그인이 필요합니다';
  end if;
  if not exists (select 1 from public.qz_profiles p where p.user_id = p_setter and p.role = 'setter') then
    raise exception 'qz:막힘:출제자만 대회를 열 수 있습니다';
  end if;
  v_title := public.qz_validate_contest_input(p_title, p_starts, p_ends);
  if char_length(v_source) > 20000 then
    raise exception 'qz:막힘:자료는 20000자 이하여야 합니다';
  end if;

  insert into public.qz_contests (setter_id, title, starts_at, ends_at)
    values (p_setter, v_title, p_starts, p_ends)
    returning id into v_id;
  insert into public.qz_contest_sources (contest_id, source_text) values (v_id, v_source);
  return v_id;
end;
$$;

-- 대회 수정(제목, 시각). 시작 전에만. 화면은 2단계에 없다.
create function public.qz_update_contest(
  p_setter  uuid,
  p_contest uuid,
  p_title   text,
  p_starts  timestamptz,
  p_ends    timestamptz
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text;
begin
  perform public.qz_lock_owned_contest(p_setter, p_contest, true);
  v_title := public.qz_validate_contest_input(p_title, p_starts, p_ends);
  update public.qz_contests set title = v_title, starts_at = p_starts, ends_at = p_ends where id = p_contest;
end;
$$;

-- 대회 삭제. 시작 전에만. 자료와 문항도 함께 지워진다. 화면은 없다(시험으로 만든 대회를 정리하는 용도).
create function public.qz_delete_contest(p_setter uuid, p_contest uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.qz_lock_owned_contest(p_setter, p_contest, true);
  delete from public.qz_contests where id = p_contest;
end;
$$;

-- 자료 저장(없으면 만들고 있으면 바꾼다)
create function public.qz_save_source(p_setter uuid, p_contest uuid, p_source text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_source text := coalesce(p_source, '');
begin
  perform public.qz_lock_owned_contest(p_setter, p_contest, true);
  if char_length(v_source) > 20000 then
    raise exception 'qz:막힘:자료는 20000자 이하여야 합니다';
  end if;
  insert into public.qz_contest_sources (contest_id, source_text) values (p_contest, v_source)
    on conflict (contest_id) do update set source_text = excluded.source_text;
end;
$$;

-- 문항 저장. p_question이 없으면 새로 만들고 있으면 고친다. 고치면 항상 초안(approved=false)으로 되돌린다.
create function public.qz_save_question(
  p_setter          uuid,
  p_contest         uuid,
  p_question        uuid,
  p_body            text,
  p_choices         text[],
  p_correct         integer,
  p_criterion       text,
  p_evidence        text,
  p_evidence_source text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_body     text := public.qz_trim(p_body);
  v_choices  text[] := '{}';
  v_글       text;
  v_i        integer;
  v_criterion text := nullif(public.qz_trim(p_criterion), '');
  v_evidence  text := nullif(public.qz_trim(p_evidence), '');
  v_source    text := nullif(public.qz_trim(p_evidence_source), '');
  v_id       uuid;
begin
  perform public.qz_lock_owned_contest(p_setter, p_contest, true);

  if char_length(v_body) < 1 or char_length(v_body) > 500 then
    raise exception 'qz:막힘:입력을 확인하세요(본문은 1~500자)';
  end if;
  if p_choices is null or array_ndims(p_choices) is distinct from 1 or array_length(p_choices, 1) is distinct from 4 then
    raise exception 'qz:막힘:입력을 확인하세요(선택지는 4개)';
  end if;
  for v_i in 1..4 loop
    v_글 := public.qz_trim(p_choices[v_i]);
    if char_length(v_글) < 1 or char_length(v_글) > 200 then
      raise exception 'qz:막힘:입력을 확인하세요(선택지 %번은 1~200자)', v_i;
    end if;
    v_choices := v_choices || v_글;
  end loop;
  if p_correct is null or p_correct < 1 or p_correct > 4 then
    raise exception 'qz:막힘:입력을 확인하세요(정답 번호는 1~4)';
  end if;
  if char_length(v_criterion) > 300 then
    raise exception 'qz:막힘:입력을 확인하세요(판단 기준은 300자 이하)';
  end if;
  if char_length(v_evidence) > 1000 then
    raise exception 'qz:막힘:입력을 확인하세요(근거 문장은 1000자 이하)';
  end if;
  if char_length(v_source) > 300 then
    raise exception 'qz:막힘:입력을 확인하세요(근거의 출처는 300자 이하)';
  end if;

  if p_question is null then
    insert into public.qz_questions (contest_id, body, choices, correct_choice, criterion, evidence, evidence_source)
      values (p_contest, v_body, v_choices, p_correct, v_criterion, v_evidence, v_source)
      returning id into v_id;
  else
    perform 1 from public.qz_questions q where q.id = p_question and q.contest_id = p_contest for update;
    if not found then
      raise exception 'qz:막힘:문항을 찾을 수 없습니다';
    end if;
    update public.qz_questions
      set body = v_body, choices = v_choices, correct_choice = p_correct,
          criterion = v_criterion, evidence = v_evidence, evidence_source = v_source,
          approved = false
      where id = p_question
      returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- 문항 삭제. 시작 전에만.
create function public.qz_delete_question(p_setter uuid, p_question uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest uuid;
begin
  select q.contest_id into v_contest from public.qz_questions q where q.id = p_question;
  -- 문항이 없으면 v_contest가 비어 로그인과 역할을 확인한 뒤 「대회를 찾을 수 없습니다」로 거부된다.
  perform public.qz_lock_owned_contest(p_setter, v_contest, true);
  delete from public.qz_questions where id = p_question;
end;
$$;

-- 승인과 승인 취소. 승인할 때는 승인 조건 4가지를 검사하고 어기면 사유와 함께 거부한다.
create function public.qz_set_approval(p_setter uuid, p_question uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest uuid;
  v_q       public.qz_questions%rowtype;
  v_어김    text[];
  v_순서    bigint;
begin
  if p_approve is null then
    raise exception 'qz:막힘:입력을 확인하세요(승인 여부)';
  end if;
  select q.contest_id into v_contest from public.qz_questions q where q.id = p_question;
  -- 문항이 없으면 v_contest가 비어 로그인과 역할을 확인한 뒤 「대회를 찾을 수 없습니다」로 거부된다.
  perform public.qz_lock_owned_contest(p_setter, v_contest, true);
  select * into v_q from public.qz_questions q where q.id = p_question for update;

  if p_approve then
    v_어김 := public.qz_approval_violations(
      v_q.contest_id, v_q.body, v_q.choices, v_q.criterion, v_q.evidence, v_q.evidence_source
    );
    if coalesce(array_length(v_어김, 1), 0) > 0 then
      -- 어느 문항인지는 본문 대신 그 대회에서 만든 순서의 번호로 가리킨다(DESIGN 5.4절)
      select count(*) into v_순서 from public.qz_questions q
        where q.contest_id = v_q.contest_id and (q.created_at, q.id) <= (v_q.created_at, v_q.id);
      raise exception 'qz:막힘:문항 %번: %', v_순서, array_to_string(v_어김, ', ');
    end if;
  end if;
  update public.qz_questions set approved = p_approve where id = p_question;
end;
$$;

-- 대회 목록과 대회 머리. 단계로 거르지 않고 개수 제한도 두지 않는다(DESIGN 5.4절, 공고 2.6.1항).
-- p_contest를 주면 그 대회 한 행만 돌려준다. 이메일과 사용자 번호는 돌려주지 않는다.
create function public.qz_contests_public(p_contest uuid default null)
returns table (
  id             uuid,
  title          text,
  starts_at      timestamptz,
  ends_at        timestamptz,
  setter_name    text,
  approved_count integer,
  stage          text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id, c.title, c.starts_at, c.ends_at, p.display_name,
         (select count(*)::integer from public.qz_questions q where q.contest_id = c.id and q.approved),
         public.qz_contest_stage(c.starts_at, c.ends_at)
  from public.qz_contests c
  join public.qz_profiles p on p.user_id = c.setter_id
  where p_contest is null or c.id = p_contest
  order by c.starts_at desc, c.id
$$;

-- 실행 권한: 함수는 만들면 기본으로 PUBLIC에 붙으므로 회수하고 service_role에만 준다(DESIGN 4.1절).
-- qz_normalize와 qz_approval_violations는 시험(TEST-PLAN V·S, H-07)에서 부르려고 service_role에 준다.
revoke execute on function public.qz_time_limit() from public, anon, authenticated, service_role;
revoke execute on function public.qz_trim(text) from public, anon, authenticated, service_role;
revoke execute on function public.qz_choices_ok(text[]) from public, anon, authenticated, service_role;
revoke execute on function public.qz_contest_stage(timestamptz, timestamptz) from public, anon, authenticated, service_role;

revoke execute on function public.qz_normalize(text) from public, anon, authenticated;
grant execute on function public.qz_normalize(text) to service_role;
revoke execute on function public.qz_approval_violations(uuid, text, text[], text, text, text) from public, anon, authenticated;
grant execute on function public.qz_approval_violations(uuid, text, text[], text, text, text) to service_role;

revoke execute on function public.qz_create_contest(uuid, text, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.qz_create_contest(uuid, text, timestamptz, timestamptz, text) to service_role;
revoke execute on function public.qz_update_contest(uuid, uuid, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.qz_update_contest(uuid, uuid, text, timestamptz, timestamptz) to service_role;
revoke execute on function public.qz_delete_contest(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qz_delete_contest(uuid, uuid) to service_role;
revoke execute on function public.qz_save_source(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.qz_save_source(uuid, uuid, text) to service_role;
revoke execute on function public.qz_save_question(uuid, uuid, uuid, text, text[], integer, text, text, text) from public, anon, authenticated;
grant execute on function public.qz_save_question(uuid, uuid, uuid, text, text[], integer, text, text, text) to service_role;
revoke execute on function public.qz_delete_question(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qz_delete_question(uuid, uuid) to service_role;
revoke execute on function public.qz_set_approval(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.qz_set_approval(uuid, uuid, boolean) to service_role;
revoke execute on function public.qz_contests_public(uuid) from public, anon, authenticated;
grant execute on function public.qz_contests_public(uuid) to service_role;
