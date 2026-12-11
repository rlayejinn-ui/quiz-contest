-- 공정한 온라인 퀴즈 대회 웹 앱의 DB 정의(공고 2.7.2항).
-- 2026-12-11에 운영 DB(Supabase)에서 Supabase MCP 읽기 전용 연결로 카탈로그를 조회해 내보냈다.
-- 테이블 6개, 함수 31개(qz_), 트리거 7개. 행 수준 보안(RLS) 정책은 일부러 하나도 두지 않았다.
-- 바뀐 순서는 db/migrations/(0001~0006)에 있다. 이 파일은 그 결과를 한 번에 만드는 정의다.
-- 함수 본문의 줄 바꿈은 LF로 맞췄다. Supabase가 이미 만들어 둔 auth.users와 역할(anon, authenticated, service_role)이 있어야 한다.

begin;
set local check_function_bodies = off;
set local search_path = public, pg_temp;

-- 0. 앞으로 만들 객체의 기본 권한 회수
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

-- 1. 테이블
create table public.qz_attempts (
  id uuid default gen_random_uuid() not null,
  contest_id uuid not null,
  player_id uuid not null,
  started_at timestamp with time zone default now() not null,
  submitted_at timestamp with time zone,
  score smallint,
  leave_count integer default 0 not null,
  layout jsonb not null
);

create table public.qz_contest_sources (
  contest_id uuid not null,
  source_text text default ''::text not null
);

create table public.qz_contests (
  id uuid default gen_random_uuid() not null,
  setter_id uuid not null,
  title text not null,
  starts_at timestamp with time zone not null,
  ends_at timestamp with time zone not null,
  created_at timestamp with time zone default now() not null
);

create table public.qz_profiles (
  user_id uuid not null,
  display_name text not null,
  role text not null,
  created_at timestamp with time zone default now() not null
);

create table public.qz_questions (
  id uuid default gen_random_uuid() not null,
  contest_id uuid not null,
  body text not null,
  choices text[] not null,
  correct_choice smallint not null,
  approved boolean default false not null,
  criterion text,
  evidence text,
  evidence_source text,
  created_at timestamp with time zone default clock_timestamp() not null
);

create table public.qz_responses (
  attempt_id uuid not null,
  question_id uuid not null,
  choice smallint not null
);

comment on table public.qz_profiles is '사용자별 표시 이름과 역할(공고 2.7.3항의 필수 테이블)';
comment on table public.qz_contests is '대회(공고 2.7.3항의 필수 테이블). 시작 뒤에는 트리거가 수정과 삭제를 거부한다';
comment on table public.qz_contest_sources is '대회의 자료(출제자 전용, 공고 2.5절 4번). 추가한 테이블';
comment on table public.qz_questions is '문항(공고 2.7.3항의 필수 테이블). criterion, evidence, evidence_source는 추가한 열(공고 2.5절 4번)';
comment on table public.qz_attempts is '응시(공고 2.7.3항의 필수 테이블). leave_count, layout은 추가한 열';
comment on table public.qz_responses is '응시의 답(공고 2.7.3항의 필수 테이블). 한 번 넣으면 고칠 수 없다';

-- 2. 함수(제약과 트리거가 쓰므로 먼저 만든다)
CREATE OR REPLACE FUNCTION public.qz_approval_violations(p_contest uuid, p_body text, p_choices text[], p_criterion text, p_evidence text, p_evidence_source text)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_attempt_view(p_player uuid, p_contest uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_a         public.qz_attempts%rowtype;
  v_questions jsonb := '[]'::jsonb;
begin
  select * into v_a from public.qz_attempts a where a.contest_id = p_contest and a.player_id = p_player;
  if not found then
    return null;
  end if;

  if v_a.submitted_at is null then
    select coalesce(jsonb_agg(
             jsonb_build_object(
               'question_id', q.id,
               'body', q.body,
               'choices', (
                 select jsonb_agg(
                          jsonb_build_object('no', o.val::integer, 'text', q.choices[o.val::integer])
                          order by o.ord
                        )
                 from jsonb_array_elements_text(l.item -> 'order') with ordinality as o(val, ord)
               )
             )
             order by l.ord
           ), '[]'::jsonb)
      into v_questions
      from jsonb_array_elements(v_a.layout) with ordinality as l(item, ord)
      join public.qz_questions q on q.id = (l.item ->> 'question_id')::uuid;
  end if;

  return jsonb_build_object(
    'attempt_id', v_a.id,
    'started_at', v_a.started_at,
    'deadline', v_a.started_at + public.qz_time_limit(),
    'server_now', now(),
    'submitted_at', v_a.submitted_at,
    'score', v_a.score,
    'late', v_a.submitted_at - v_a.started_at > public.qz_time_limit(),
    'leave_count', v_a.leave_count,
    'questions', v_questions
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_attempts_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if tg_op = 'DELETE' then
    raise exception 'qz:막힘:응시 기록은 지울 수 없습니다';
  end if;

  if tg_op = 'INSERT' then
    if exists (select 1 from public.qz_contests c where c.id = new.contest_id and c.setter_id = new.player_id) then
      raise exception 'qz:막힘:자기 대회에는 응시할 수 없습니다';
    end if;
    if not exists (select 1 from public.qz_profiles p where p.user_id = new.player_id and p.role = 'player') then
      raise exception 'qz:막힘:응시자만 응시할 수 있습니다';
    end if;
    return new;
  end if;

  if old.submitted_at is not null then
    raise exception 'qz:막힘:이미 낸 응시는 바꿀 수 없습니다';
  end if;
  if new.id is distinct from old.id
     or new.contest_id is distinct from old.contest_id
     or new.player_id is distinct from old.player_id
     or new.started_at is distinct from old.started_at
     or new.layout is distinct from old.layout then
    raise exception 'qz:막힘:응시의 대회, 응시자, 시작 시각, 섞기 값은 바꿀 수 없습니다';
  end if;
  -- 이탈 횟수는 서버가 1씩 늘리기만 한다(PRD FR-34)
  if new.leave_count <> old.leave_count and new.leave_count <> old.leave_count + 1 then
    raise exception 'qz:막힘:화면 이탈 횟수는 1씩만 늘 수 있습니다';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_choices_ok(p_choices text[])
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select p_choices is not null
    and array_ndims(p_choices) = 1
    and array_length(p_choices, 1) = 4
    and not exists (
      select 1 from unnest(p_choices) as c
      where c is null or public.qz_normalize(c) = '' or char_length(c) > 200
    )
$function$
;

CREATE OR REPLACE FUNCTION public.qz_contest_sources_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_contest_stage(p_starts timestamp with time zone, p_ends timestamp with time zone)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select case
    when now() < p_starts then 'upcoming'
    when now() <= p_ends then 'running'
    when now() < p_ends + public.qz_time_limit() then 'ended'
    else 'revealed'
  end
$function$
;

CREATE OR REPLACE FUNCTION public.qz_contests_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_contests_public(p_contest uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, title text, starts_at timestamp with time zone, ends_at timestamp with time zone, setter_name text, approved_count integer, stage text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select c.id, c.title, c.starts_at, c.ends_at, p.display_name,
         (select count(*)::integer from public.qz_questions q where q.contest_id = c.id and q.approved),
         public.qz_contest_stage(c.starts_at, c.ends_at)
  from public.qz_contests c
  join public.qz_profiles p on p.user_id = c.setter_id
  where p_contest is null or c.id = p_contest
  order by c.starts_at desc, c.id
$function$
;

CREATE OR REPLACE FUNCTION public.qz_create_contest(p_setter uuid, p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone, p_source text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_create_profile(p_user uuid, p_name text, p_role text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if p_user is null then
    raise exception 'qz:막힘:로그인이 필요합니다';
  end if;
  if p_role is null or p_role not in ('setter', 'player') then
    raise exception 'qz:막힘:역할을 고르세요';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 20 then
    raise exception 'qz:막힘:표시 이름은 1~20자여야 합니다';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'qz:막힘:로그인이 필요합니다';
  end if;
  if exists (select 1 from public.qz_profiles where user_id = p_user) then
    raise exception 'qz:막힘:이미 프로필이 있어 역할을 다시 고를 수 없습니다';
  end if;

  begin
    insert into public.qz_profiles (user_id, display_name, role)
    values (p_user, v_name, p_role);
  exception when unique_violation then
    -- 동시에 두 번 보낸 경우: 먼저 들어간 쪽이 이긴다.
    raise exception 'qz:막힘:이미 프로필이 있어 역할을 다시 고를 수 없습니다';
  end;

  return p_role;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_delete_contest(p_setter uuid, p_contest uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform public.qz_lock_owned_contest(p_setter, p_contest, true);
  delete from public.qz_contests where id = p_contest;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_delete_question(p_setter uuid, p_question uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_contest uuid;
begin
  select q.contest_id into v_contest from public.qz_questions q where q.id = p_question;
  -- 문항이 없으면 v_contest가 비어 로그인과 역할을 확인한 뒤 「대회를 찾을 수 없습니다」로 거부된다.
  perform public.qz_lock_owned_contest(p_setter, v_contest, true);
  delete from public.qz_questions where id = p_question;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_leaderboard(p_contest uuid)
 RETURNS TABLE(rank integer, display_name text, score integer, elapsed integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with t as (
    select a.id as attempt_id,
           p.display_name as name,
           a.score::integer as points,
           floor(extract(epoch from a.submitted_at - a.started_at))::integer as seconds
    from public.qz_attempts a
    join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest
      and a.submitted_at is not null
      and a.submitted_at - a.started_at <= public.qz_time_limit()
  )
  select (rank() over (order by t.points desc, t.seconds asc))::integer, t.name, t.points, t.seconds
  from t
  order by t.points desc, t.seconds asc, t.name, t.attempt_id
$function$
;

CREATE OR REPLACE FUNCTION public.qz_lock_owned_contest(p_setter uuid, p_contest uuid, p_before_start boolean)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_my_answers(p_player uuid, p_contest uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_a        public.qz_attempts%rowtype;
  v_revealed boolean;
  v_rows     jsonb;
begin
  select * into v_a from public.qz_attempts a where a.contest_id = p_contest and a.player_id = p_player;
  if not found or v_a.submitted_at is null then
    return null;
  end if;
  select public.qz_contest_stage(c.starts_at, c.ends_at) = 'revealed' into v_revealed
    from public.qz_contests c where c.id = p_contest;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'no', l.ord,
             'body', case when v_revealed then q.body end,
             'choice_text', q.choices[r.choice],
             'correct_text', case when v_revealed then q.choices[q.correct_choice] end
           )
           order by l.ord
         ), '[]'::jsonb)
    into v_rows
    from jsonb_array_elements(v_a.layout) with ordinality as l(item, ord)
    join public.qz_questions q on q.id = (l.item ->> 'question_id')::uuid
    left join public.qz_responses r on r.attempt_id = v_a.id and r.question_id = q.id;

  return jsonb_build_object(
    'score', v_a.score,
    'late', v_a.submitted_at - v_a.started_at > public.qz_time_limit(),
    'revealed', v_revealed,
    'rows', v_rows
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_normalize(p_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select public.qz_trim(
    regexp_replace(
      coalesce(p_text, ''),
      '[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+',
      ' ',
      'g'
    )
  )
$function$
;

CREATE OR REPLACE FUNCTION public.qz_profiles_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if tg_op = 'DELETE' then
    raise exception 'qz:막힘:프로필은 지울 수 없습니다';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'qz:막힘:사용자 번호는 바꿀 수 없습니다';
  end if;
  if new.role is distinct from old.role then
    raise exception 'qz:막힘:역할은 바꿀 수 없습니다';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_questions_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_questions_freeze()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_record_leave(p_player uuid, p_attempt uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_count integer;
begin
  update public.qz_attempts
    set leave_count = leave_count + 1
    where id = p_attempt and player_id = p_player and submitted_at is null
    returning leave_count into v_count;
  if v_count is null then
    raise exception 'qz:막힘:화면 이탈을 기록할 수 없습니다';
  end if;
  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_responses_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if tg_op <> 'INSERT' then
    raise exception 'qz:막힘:낸 답은 바꾸거나 지울 수 없습니다';
  end if;
  if exists (select 1 from public.qz_attempts a where a.id = new.attempt_id and a.submitted_at is not null) then
    raise exception 'qz:막힘:이미 낸 응시에는 답을 더할 수 없습니다';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_save_question(p_setter uuid, p_contest uuid, p_question uuid, p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_save_source(p_setter uuid, p_contest uuid, p_source text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_set_approval(p_setter uuid, p_question uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.qz_setter_attempts(p_setter uuid, p_contest uuid)
 RETURNS TABLE(display_name text, started_at timestamp with time zone, submitted_at timestamp with time zone, status text, leave_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if p_setter is null then
    raise exception 'qz:막힘:로그인이 필요합니다';
  end if;
  if not exists (select 1 from public.qz_profiles p where p.user_id = p_setter and p.role = 'setter') then
    raise exception 'qz:막힘:출제자만 볼 수 있습니다';
  end if;
  if not exists (select 1 from public.qz_contests c where c.id = p_contest and c.setter_id = p_setter) then
    raise exception 'qz:막힘:자기 대회만 볼 수 있습니다';
  end if;

  return query
    select p.display_name,
           a.started_at,
           a.submitted_at,
           case
             when a.submitted_at is null then 'in_progress'
             when a.submitted_at - a.started_at > public.qz_time_limit() then 'late'
             else 'on_time'
           end,
           a.leave_count
    from public.qz_attempts a
    join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest
    order by a.started_at, a.id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_start_attempt(p_player uuid, p_contest uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_setter uuid;
  v_starts timestamptz;
  v_ends   timestamptz;
  v_id     uuid;
  v_count  integer;
  v_layout jsonb;
begin
  if p_player is null then
    raise exception 'qz:막힘:로그인이 필요합니다';
  end if;
  select c.setter_id, c.starts_at, c.ends_at into v_setter, v_starts, v_ends
    from public.qz_contests c where c.id = p_contest;
  if not found then
    raise exception 'qz:막힘:대회를 찾을 수 없습니다';
  end if;
  if v_setter = p_player then
    raise exception 'qz:막힘:자기 대회에는 응시할 수 없습니다';
  end if;
  if not exists (select 1 from public.qz_profiles p where p.user_id = p_player and p.role = 'player') then
    raise exception 'qz:막힘:응시자만 응시할 수 있습니다';
  end if;

  -- 기존 응시 확인이 먼저다
  select a.id into v_id from public.qz_attempts a where a.contest_id = p_contest and a.player_id = p_player;
  if found then
    return jsonb_build_object('attempt_id', v_id, 'resumed', true);
  end if;

  if now() < v_starts then
    raise exception 'qz:막힘:대회가 시작되기 전이라 응시할 수 없습니다';
  end if;
  if now() > v_ends then
    raise exception 'qz:막힘:대회가 끝나 응시를 시작할 수 없습니다';
  end if;
  select count(*) into v_count from public.qz_questions q where q.contest_id = p_contest and q.approved;
  if v_count < 5 or v_count > 20 then
    raise exception 'qz:막힘:승인한 문항이 5개 이상 20개 이하일 때만 응시할 수 있습니다';
  end if;

  -- 문항 순서와 문항별 선택지 순서를 섞는다(공고 2.2절 7번).
  -- 안쪽 하위 질의의 「q.id is not null」은 바깥 문항을 참조하게 해서 문항마다 새로 섞게 한다. 지우지 않는다.
  select jsonb_agg(
           jsonb_build_object(
             'question_id', q.id,
             'order', (select jsonb_agg(n order by random()) from generate_series(1, 4) as n where q.id is not null)
           )
           order by random()
         )
    into v_layout
    from public.qz_questions q
    where q.contest_id = p_contest and q.approved;

  insert into public.qz_attempts (contest_id, player_id, layout)
    values (p_contest, p_player, v_layout)
    on conflict (contest_id, player_id) do nothing
    returning id into v_id;
  if v_id is null then
    -- 동시에 두 번 눌러 다른 쪽이 먼저 만들었다
    select a.id into v_id from public.qz_attempts a where a.contest_id = p_contest and a.player_id = p_player;
    return jsonb_build_object('attempt_id', v_id, 'resumed', true);
  end if;
  return jsonb_build_object('attempt_id', v_id, 'resumed', false);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_submit_attempt(p_player uuid, p_attempt uuid, p_answers jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_a     public.qz_attempts%rowtype;
  v_now   timestamptz := now();
  v_late  boolean;
  v_score integer := 0;
begin
  if p_player is null then
    raise exception 'qz:막힘:로그인이 필요합니다';
  end if;
  -- 동시에 두 번 내면 뒤의 요청은 여기서 기다린 뒤 「이미 냈음」이 된다
  select * into v_a from public.qz_attempts a where a.id = p_attempt and a.player_id = p_player for update;
  if not found then
    raise exception 'qz:막힘:내 응시가 아닙니다';
  end if;
  if v_a.submitted_at is not null then
    raise exception 'qz:막힘:이미 냈음';
  end if;

  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    raise exception 'qz:막힘:입력을 확인하세요(답안)';
  end if;
  if jsonb_array_length(p_answers) > 100 then
    raise exception 'qz:막힘:입력을 확인하세요(답안)';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_answers) as e(item)
    where jsonb_typeof(e.item) <> 'object' or jsonb_typeof(e.item -> 'question_id') is distinct from 'string'
  ) then
    raise exception 'qz:막힘:입력을 확인하세요(답안)';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_answers) as e(item)
    where jsonb_typeof(e.item -> 'choice') is distinct from 'number' or (e.item ->> 'choice') not in ('1', '2', '3', '4')
  ) then
    raise exception 'qz:막힘:입력을 확인하세요(선택지 번호는 1~4)';
  end if;
  if (
    select count(*) <> count(distinct lower(e.item ->> 'question_id'))
    from jsonb_array_elements(p_answers) as e(item)
  ) then
    raise exception 'qz:막힘:입력을 확인하세요(같은 문항의 답이 두 번 있습니다)';
  end if;

  v_late := v_now - v_a.started_at > public.qz_time_limit();

  -- 내 섞기 값에 있는 문항의 답만 받는다. 답하지 않은 문항은 행을 만들지 않는다(오답).
  insert into public.qz_responses (attempt_id, question_id, choice)
    select v_a.id, (l.item ->> 'question_id')::uuid, (e.item ->> 'choice')::smallint
    from jsonb_array_elements(v_a.layout) as l(item)
    join jsonb_array_elements(p_answers) as e(item)
      on lower(e.item ->> 'question_id') = l.item ->> 'question_id';

  if not v_late then
    select count(*) into v_score
      from public.qz_responses r
      join public.qz_questions q on q.id = r.question_id and q.correct_choice = r.choice
      where r.attempt_id = v_a.id;
  end if;

  update public.qz_attempts set submitted_at = v_now, score = v_score where id = v_a.id;
  return jsonb_build_object('late', v_late, 'score', v_score);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_time_limit()
 RETURNS interval
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$ select interval '5 minutes' $function$
;

CREATE OR REPLACE FUNCTION public.qz_trim(p_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select regexp_replace(
    coalesce(p_text, ''),
    '^[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+|[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$',
    '',
    'g'
  )
$function$
;

CREATE OR REPLACE FUNCTION public.qz_update_contest(p_setter uuid, p_contest uuid, p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_title text;
begin
  perform public.qz_lock_owned_contest(p_setter, p_contest, true);
  v_title := public.qz_validate_contest_input(p_title, p_starts, p_ends);
  update public.qz_contests set title = v_title, starts_at = p_starts, ends_at = p_ends where id = p_contest;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_validate_contest_input(p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

-- 3. 기본 키, 고유, 검사 제약
alter table public.qz_attempts add constraint qz_attempts_pkey PRIMARY KEY (id);
alter table public.qz_attempts add constraint qz_attempts_once_uq UNIQUE (contest_id, player_id);
alter table public.qz_attempts add constraint qz_attempts_leave_chk CHECK ((leave_count >= 0));
alter table public.qz_attempts add constraint qz_attempts_score_chk CHECK (((score >= 0) AND (score <= 20)));
alter table public.qz_attempts add constraint qz_attempts_score_pair_chk CHECK (((submitted_at IS NULL) = (score IS NULL)));
alter table public.qz_attempts add constraint qz_attempts_submit_order_chk CHECK ((submitted_at >= started_at));
alter table public.qz_contest_sources add constraint qz_contest_sources_pkey PRIMARY KEY (contest_id);
alter table public.qz_contest_sources add constraint qz_contest_sources_len_chk CHECK ((char_length(source_text) <= 20000));
alter table public.qz_contests add constraint qz_contests_pkey PRIMARY KEY (id);
alter table public.qz_contests add constraint qz_contests_length_chk CHECK ((((ends_at - starts_at) >= '00:06:00'::interval) AND ((ends_at - starts_at) <= '24:00:00'::interval)));
alter table public.qz_contests add constraint qz_contests_title_chk CHECK ((((char_length(title) >= 1) AND (char_length(title) <= 100)) AND (title = qz_trim(title))));
alter table public.qz_profiles add constraint qz_profiles_pkey PRIMARY KEY (user_id);
alter table public.qz_profiles add constraint qz_profiles_display_name_len_chk CHECK ((((char_length(display_name) >= 1) AND (char_length(display_name) <= 20)) AND (display_name = btrim(display_name))));
alter table public.qz_profiles add constraint qz_profiles_role_chk CHECK ((role = ANY (ARRAY['setter'::text, 'player'::text])));
alter table public.qz_questions add constraint qz_questions_pkey PRIMARY KEY (id);
alter table public.qz_questions add constraint qz_questions_body_chk CHECK ((((char_length(body) >= 1) AND (char_length(body) <= 500)) AND (body = qz_trim(body))));
alter table public.qz_questions add constraint qz_questions_choices_chk CHECK (qz_choices_ok(choices));
alter table public.qz_questions add constraint qz_questions_correct_chk CHECK (((correct_choice >= 1) AND (correct_choice <= 4)));
alter table public.qz_questions add constraint qz_questions_criterion_len_chk CHECK ((char_length(criterion) <= 300));
alter table public.qz_questions add constraint qz_questions_evidence_len_chk CHECK ((char_length(evidence) <= 1000));
alter table public.qz_questions add constraint qz_questions_evidence_source_len_chk CHECK ((char_length(evidence_source) <= 300));
alter table public.qz_responses add constraint qz_responses_pkey PRIMARY KEY (attempt_id, question_id);
alter table public.qz_responses add constraint qz_responses_choice_chk CHECK (((choice >= 1) AND (choice <= 4)));

-- 4. 외래 키
alter table public.qz_attempts add constraint qz_attempts_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id) ON DELETE RESTRICT;
alter table public.qz_attempts add constraint qz_attempts_player_id_fkey FOREIGN KEY (player_id) REFERENCES qz_profiles(user_id) ON DELETE RESTRICT;
alter table public.qz_contest_sources add constraint qz_contest_sources_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id) ON DELETE CASCADE;
alter table public.qz_contests add constraint qz_contests_setter_id_fkey FOREIGN KEY (setter_id) REFERENCES qz_profiles(user_id) ON DELETE RESTRICT;
alter table public.qz_profiles add constraint qz_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
alter table public.qz_questions add constraint qz_questions_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id) ON DELETE CASCADE;
alter table public.qz_responses add constraint qz_responses_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES qz_attempts(id) ON DELETE RESTRICT;
alter table public.qz_responses add constraint qz_responses_question_id_fkey FOREIGN KEY (question_id) REFERENCES qz_questions(id) ON DELETE RESTRICT;

-- 5. 인덱스
CREATE INDEX qz_attempts_player_idx ON public.qz_attempts USING btree (player_id);
CREATE INDEX qz_contests_setter_idx ON public.qz_contests USING btree (setter_id);
CREATE INDEX qz_questions_contest_idx ON public.qz_questions USING btree (contest_id, created_at, id);
CREATE INDEX qz_responses_question_idx ON public.qz_responses USING btree (question_id);

-- 6. 트리거
CREATE TRIGGER qz_attempts_guard BEFORE INSERT OR DELETE OR UPDATE ON public.qz_attempts FOR EACH ROW EXECUTE FUNCTION qz_attempts_guard();
CREATE TRIGGER qz_contest_sources_guard BEFORE INSERT OR DELETE OR UPDATE ON public.qz_contest_sources FOR EACH ROW EXECUTE FUNCTION qz_contest_sources_guard();
CREATE TRIGGER qz_contests_guard BEFORE INSERT OR DELETE OR UPDATE ON public.qz_contests FOR EACH ROW EXECUTE FUNCTION qz_contests_guard();
CREATE TRIGGER qz_profiles_guard BEFORE DELETE OR UPDATE ON public.qz_profiles FOR EACH ROW EXECUTE FUNCTION qz_profiles_guard();
CREATE TRIGGER qz_questions_t1_freeze BEFORE INSERT OR DELETE OR UPDATE ON public.qz_questions FOR EACH ROW EXECUTE FUNCTION qz_questions_freeze();
CREATE TRIGGER qz_questions_t2_approval BEFORE INSERT OR UPDATE ON public.qz_questions FOR EACH ROW EXECUTE FUNCTION qz_questions_approval();
CREATE TRIGGER qz_responses_guard BEFORE INSERT OR DELETE OR UPDATE ON public.qz_responses FOR EACH ROW EXECUTE FUNCTION qz_responses_guard();

-- 7. 행 수준 보안: 켜고 강제하며 정책은 두지 않는다(브라우저의 직접 접근은 모두 거부)
alter table public.qz_attempts enable row level security;
alter table public.qz_attempts force row level security;
alter table public.qz_contest_sources enable row level security;
alter table public.qz_contest_sources force row level security;
alter table public.qz_contests enable row level security;
alter table public.qz_contests force row level security;
alter table public.qz_profiles enable row level security;
alter table public.qz_profiles force row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_questions force row level security;
alter table public.qz_responses enable row level security;
alter table public.qz_responses force row level security;

-- 8. 테이블 권한: 서버(service_role)의 읽기만. 쓰기는 아래 함수로만 한다
revoke all on table public.qz_attempts from public, anon, authenticated, service_role;
grant select on table public.qz_attempts to service_role;
revoke all on table public.qz_contest_sources from public, anon, authenticated, service_role;
grant select on table public.qz_contest_sources to service_role;
revoke all on table public.qz_contests from public, anon, authenticated, service_role;
grant select on table public.qz_contests to service_role;
revoke all on table public.qz_profiles from public, anon, authenticated, service_role;
grant select on table public.qz_profiles to service_role;
revoke all on table public.qz_questions from public, anon, authenticated, service_role;
grant select on table public.qz_questions to service_role;
revoke all on table public.qz_responses from public, anon, authenticated, service_role;

-- 9. 함수 실행 권한
revoke all on function public.qz_approval_violations(p_contest uuid, p_body text, p_choices text[], p_criterion text, p_evidence text, p_evidence_source text) from public, anon, authenticated, service_role;
grant execute on function public.qz_approval_violations(p_contest uuid, p_body text, p_choices text[], p_criterion text, p_evidence text, p_evidence_source text) to service_role;
revoke all on function public.qz_attempt_view(p_player uuid, p_contest uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_attempt_view(p_player uuid, p_contest uuid) to service_role;
revoke all on function public.qz_attempts_guard() from public, anon, authenticated, service_role;
revoke all on function public.qz_choices_ok(p_choices text[]) from public, anon, authenticated, service_role;
revoke all on function public.qz_contest_sources_guard() from public, anon, authenticated, service_role;
revoke all on function public.qz_contest_stage(p_starts timestamp with time zone, p_ends timestamp with time zone) from public, anon, authenticated, service_role;
revoke all on function public.qz_contests_guard() from public, anon, authenticated, service_role;
revoke all on function public.qz_contests_public(p_contest uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_contests_public(p_contest uuid) to service_role;
revoke all on function public.qz_create_contest(p_setter uuid, p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone, p_source text) from public, anon, authenticated, service_role;
grant execute on function public.qz_create_contest(p_setter uuid, p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone, p_source text) to service_role;
revoke all on function public.qz_create_profile(p_user uuid, p_name text, p_role text) from public, anon, authenticated, service_role;
grant execute on function public.qz_create_profile(p_user uuid, p_name text, p_role text) to service_role;
revoke all on function public.qz_delete_contest(p_setter uuid, p_contest uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_delete_contest(p_setter uuid, p_contest uuid) to service_role;
revoke all on function public.qz_delete_question(p_setter uuid, p_question uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_delete_question(p_setter uuid, p_question uuid) to service_role;
revoke all on function public.qz_leaderboard(p_contest uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_leaderboard(p_contest uuid) to service_role;
revoke all on function public.qz_lock_owned_contest(p_setter uuid, p_contest uuid, p_before_start boolean) from public, anon, authenticated, service_role;
revoke all on function public.qz_my_answers(p_player uuid, p_contest uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_my_answers(p_player uuid, p_contest uuid) to service_role;
revoke all on function public.qz_normalize(p_text text) from public, anon, authenticated, service_role;
grant execute on function public.qz_normalize(p_text text) to service_role;
revoke all on function public.qz_profiles_guard() from public, anon, authenticated, service_role;
revoke all on function public.qz_questions_approval() from public, anon, authenticated, service_role;
revoke all on function public.qz_questions_freeze() from public, anon, authenticated, service_role;
revoke all on function public.qz_record_leave(p_player uuid, p_attempt uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_record_leave(p_player uuid, p_attempt uuid) to service_role;
revoke all on function public.qz_responses_guard() from public, anon, authenticated, service_role;
revoke all on function public.qz_save_question(p_setter uuid, p_contest uuid, p_question uuid, p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text) from public, anon, authenticated, service_role;
grant execute on function public.qz_save_question(p_setter uuid, p_contest uuid, p_question uuid, p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text) to service_role;
revoke all on function public.qz_save_source(p_setter uuid, p_contest uuid, p_source text) from public, anon, authenticated, service_role;
grant execute on function public.qz_save_source(p_setter uuid, p_contest uuid, p_source text) to service_role;
revoke all on function public.qz_set_approval(p_setter uuid, p_question uuid, p_approve boolean) from public, anon, authenticated, service_role;
grant execute on function public.qz_set_approval(p_setter uuid, p_question uuid, p_approve boolean) to service_role;
revoke all on function public.qz_setter_attempts(p_setter uuid, p_contest uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_setter_attempts(p_setter uuid, p_contest uuid) to service_role;
revoke all on function public.qz_start_attempt(p_player uuid, p_contest uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_start_attempt(p_player uuid, p_contest uuid) to service_role;
revoke all on function public.qz_submit_attempt(p_player uuid, p_attempt uuid, p_answers jsonb) from public, anon, authenticated, service_role;
grant execute on function public.qz_submit_attempt(p_player uuid, p_attempt uuid, p_answers jsonb) to service_role;
revoke all on function public.qz_time_limit() from public, anon, authenticated, service_role;
revoke all on function public.qz_trim(p_text text) from public, anon, authenticated, service_role;
revoke all on function public.qz_update_contest(p_setter uuid, p_contest uuid, p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.qz_update_contest(p_setter uuid, p_contest uuid, p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone) to service_role;
revoke all on function public.qz_validate_contest_input(p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone) from public, anon, authenticated, service_role;

-- 10. Supabase의 「새 테이블에 RLS 자동 켜기」가 만든 함수(이벤트 트리거 ensure_rls). 만든 것은 Supabase이고 실행 권한만 회수한다
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;

commit;
