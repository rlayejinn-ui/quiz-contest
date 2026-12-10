-- 마이그레이션 0006: 응시, 제출, 순위표, 화면 이탈 기록(PLAN 7.3절)
-- 적용 방법: Supabase 대시보드의 SQL Editor에 이 파일 전체를 붙여 넣고 한 번 실행한다.
--   Windows PowerShell 5.1에서 복사할 때는 -Encoding UTF8을 붙인다(PLAN 7.1절의 SQL 복사 명령 메모).
-- 기준 문서: docs/DESIGN.md 4장(접근 제한), 5.2~5.6절(테이블, 트리거, 함수, 응시, 순위표), 11장(이탈)
-- 이 파일 하나로 끝나며 한 트랜잭션에서 실행된다(중간에 오류가 나면 아무것도 만들어지지 않는다).
-- 시각 판정은 모두 now()로 한다. 클라이언트가 보낸 시각과 점수는 받지 않는다.

-- ① 테이블 ---------------------------------------------------------------------
create table public.qz_attempts (
  id           uuid primary key default gen_random_uuid(),
  contest_id   uuid not null references public.qz_contests (id) on delete restrict,
  player_id    uuid not null references public.qz_profiles (user_id) on delete restrict,
  started_at   timestamptz not null default now(),
  submitted_at timestamptz,
  score        smallint constraint qz_attempts_score_chk check (score between 0 and 20),
  leave_count  integer not null default 0 constraint qz_attempts_leave_chk check (leave_count >= 0),
  -- 응시를 시작할 때 정한 섞기 결과: [{"question_id": "...", "order": [3,1,4,2]}, ...]
  layout       jsonb not null,
  -- 한 대회에 한 번만 응시(공고 2.2절 4번). 동시 요청도 이 제약이 막는다
  constraint qz_attempts_once_uq unique (contest_id, player_id),
  constraint qz_attempts_submit_order_chk check (submitted_at >= started_at),
  constraint qz_attempts_score_pair_chk check ((submitted_at is null) = (score is null))
);
create index qz_attempts_player_idx on public.qz_attempts (player_id);
comment on table public.qz_attempts is '응시(공고 2.7.3항의 필수 테이블). leave_count, layout은 추가한 열';

create table public.qz_responses (
  attempt_id  uuid not null references public.qz_attempts (id) on delete restrict,
  question_id uuid not null references public.qz_questions (id) on delete restrict,
  -- 섞기 전 번호(1~4)
  choice      smallint not null constraint qz_responses_choice_chk check (choice between 1 and 4),
  primary key (attempt_id, question_id)
);
create index qz_responses_question_idx on public.qz_responses (question_id);
comment on table public.qz_responses is '응시의 답(공고 2.7.3항의 필수 테이블). 한 번 넣으면 고칠 수 없다';

-- ② RLS와 권한 -------------------------------------------------------------------
alter table public.qz_attempts enable row level security;
alter table public.qz_attempts force row level security;
alter table public.qz_responses enable row level security;
alter table public.qz_responses force row level security;

revoke all on table public.qz_attempts from public, anon, authenticated, service_role;
revoke all on table public.qz_responses from public, anon, authenticated, service_role;

-- service_role에 준 권한: qz_attempts의 select만(대회 화면이 내 응시의 상태를 읽는다). qz_responses에는 없음
grant select on table public.qz_attempts to service_role;

-- ③ 트리거 -------------------------------------------------------------------------
-- 함수를 거치지 않은 변경도 규칙을 어기지 못하게 막는다(DESIGN 5.3절).
create function public.qz_attempts_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

create trigger qz_attempts_guard
  before insert or update or delete on public.qz_attempts
  for each row execute function public.qz_attempts_guard();

create function public.qz_responses_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'qz:막힘:낸 답은 바꾸거나 지울 수 없습니다';
  end if;
  if exists (select 1 from public.qz_attempts a where a.id = new.attempt_id and a.submitted_at is not null) then
    raise exception 'qz:막힘:이미 낸 응시에는 답을 더할 수 없습니다';
  end if;
  return new;
end;
$$;

create trigger qz_responses_guard
  before insert or update or delete on public.qz_responses
  for each row execute function public.qz_responses_guard();

revoke execute on function public.qz_attempts_guard() from public, anon, authenticated, service_role;
revoke execute on function public.qz_responses_guard() from public, anon, authenticated, service_role;

-- ④ 서버 코드가 부르는 함수 ------------------------------------------------------------
-- 첫 인자는 서버 코드가 세션에서 얻은 사용자 번호다. 역할과 소유는 함수 안에서 다시 확인한다.

-- 응시 시작. 내 응시가 이미 있으면 시각과 문항 수를 보지 않고 그 응시를 돌려준다(DESIGN 5.5절, 공고 2.2절 4번·5번).
create function public.qz_start_attempt(p_player uuid, p_contest uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

-- 응시 화면. 대회 단계와 시각을 검사하지 않는다(DESIGN 5.4절). 정답은 담지 않는다. 제출한 뒤에는 문항도 담지 않는다.
create function public.qz_attempt_view(p_player uuid, p_contest uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

-- 제출. 대회 단계와 시각으로 거부하지 않는다. 시각은 지각 여부를 정할 때만 쓴다(DESIGN 5.5절).
create function public.qz_submit_attempt(p_player uuid, p_attempt uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

-- 화면 이탈 기록. 내 응시이고 제출 전일 때만 1 늘린다(DESIGN 11장).
create function public.qz_record_leave(p_player uuid, p_attempt uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

-- 내 답안. 제출 전이면 null. 정답 공개 시각 전에는 본문과 정답을 가져오지 않는다(DESIGN 5.4절, 9.2절).
create function public.qz_my_answers(p_player uuid, p_contest uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

-- 순위표. 제한 시간 안에 낸 응시만. 돌려주는 열은 네 가지뿐이다(DESIGN 5.6절, 공고 2.3절 4번).
create function public.qz_leaderboard(p_contest uuid)
returns table (rank integer, display_name text, score integer, elapsed integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

-- 출제자의 응시 목록(공고 2.2절 8번). 사용자 번호와 이메일은 돌려주지 않는다.
create function public.qz_setter_attempts(p_setter uuid, p_contest uuid)
returns table (display_name text, started_at timestamptz, submitted_at timestamptz, status text, leave_count integer)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

-- 실행 권한: 함수는 만들면 기본으로 PUBLIC에 붙으므로 회수하고 service_role에만 준다(DESIGN 4.1절).
revoke execute on function public.qz_start_attempt(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qz_start_attempt(uuid, uuid) to service_role;
revoke execute on function public.qz_attempt_view(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qz_attempt_view(uuid, uuid) to service_role;
revoke execute on function public.qz_submit_attempt(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.qz_submit_attempt(uuid, uuid, jsonb) to service_role;
revoke execute on function public.qz_record_leave(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qz_record_leave(uuid, uuid) to service_role;
revoke execute on function public.qz_my_answers(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qz_my_answers(uuid, uuid) to service_role;
revoke execute on function public.qz_leaderboard(uuid) from public, anon, authenticated;
grant execute on function public.qz_leaderboard(uuid) to service_role;
revoke execute on function public.qz_setter_attempts(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qz_setter_attempts(uuid, uuid) to service_role;
