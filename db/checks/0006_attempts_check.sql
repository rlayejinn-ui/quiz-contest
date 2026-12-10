-- 확인용 SQL: 마이그레이션 0006(응시, 제출, 순위표, 이탈)의 규칙이 실제 DB에서 동작하는가
-- 실행 방법: SQL Editor(postgres 역할)에 이 파일 전체를 붙여 넣고 한 번 실행한다.
--   Windows PowerShell 5.1에서 복사할 때는 -Encoding UTF8을 붙인다(PLAN 7.1절의 SQL 복사 명령 메모).
-- 이 SQL은 끝에서 일부러 오류를 내서 안에서 한 일을 전부 되돌린다. 결과는 빨간 오류 문구에 나온다.
--   - 오류 문구가 「qz:확인:」으로 시작하면 정상 실행이다. 그 뒤의 내용을 읽는다.
--   - 다른 오류가 나오면 확인에 실패한 것이다(그 오류를 그대로 알려 준다).
-- 채점용 프로필(출제자1, 출제자2, 응시자1~3)을 쓰지만 안에서 만든 대회, 문항, 응시는 모두 롤백되어 남지 않는다.
-- 이 트랜잭션 안에서는 now()가 고정되어 300초 정각 같은 경계를 정확히 만들 수 있다.
-- 「시작한 대회」와 「끝난 대회」는 대회 트리거를 잠깐 끄고 시각을 옮겨 만든다(이것도 롤백된다).
-- 문구에 사용자 번호와 이메일은 싣지 않는다.
do $$
declare
  v_a      uuid;     -- 출제자1
  v_b      uuid;     -- 출제자2
  v_1      uuid;     -- 응시자1
  v_2      uuid;     -- 응시자2
  v_3      uuid;     -- 응시자3
  v_대회   uuid[] := '{}';
  v_문항수 integer[] := array[5, 5, 5, 4, 21, 20, 5, 5, 5];
  -- 대회 번호(배열 칸): 1 진행, 2 시작 전, 3 끝남, 4 승인 4개, 5 승인 21개, 6 승인 20개, 7 순위 경계, 8 동점, 9 300초 경계
  v_c      uuid;
  v_q      uuid;
  v_응시   uuid;     -- 응시자1의 진행 대회 응시
  v_늦은   uuid;     -- 응시자1의 끝난 대회 응시
  v_화면   jsonb;
  v_답     jsonb;
  v_값     text;
  v_표     text[];
  v_테스트 text[];
  v_sql    text;
  v_메시지 text;
  v_통과   integer := 0;
  v_실패   integer := 0;
  v_결과   text := '';
  i        integer;
  j        integer;
begin
  select user_id into v_a from public.qz_profiles where display_name = '출제자1';
  select user_id into v_b from public.qz_profiles where display_name = '출제자2';
  select user_id into v_1 from public.qz_profiles where display_name = '응시자1';
  select user_id into v_2 from public.qz_profiles where display_name = '응시자2';
  select user_id into v_3 from public.qz_profiles where display_name = '응시자3';
  if v_a is null or v_b is null or v_1 is null or v_2 is null or v_3 is null then
    raise exception '채점용 프로필 5개를 찾지 못했습니다';
  end if;

  -- 준비: 문항 i번의 정답은 ((i - 1) % 4) + 1
  for i in 1..array_length(v_문항수, 1) loop
    v_c := public.qz_create_contest(v_a, '[확인] 응시 대회 ' || i::text, now() + interval '60 minutes', now() + interval '90 minutes', '자료 문장');
    for j in 1..v_문항수[i] loop
      v_q := public.qz_save_question(v_a, v_c, null, '확인 문항 ' || j::text, array['가', '나', '다', '라'], ((j - 1) % 4) + 1, null, '자료 문장', '확인용 자료');
      perform public.qz_set_approval(v_a, v_q, true);
    end loop;
    v_대회 := v_대회 || v_c;
  end loop;
  alter table public.qz_contests disable trigger qz_contests_guard;
  update public.qz_contests set starts_at = now() - interval '1 minute', ends_at = now() + interval '20 minutes'
    where id = any (v_대회) and id <> v_대회[2] and id <> v_대회[3];
  update public.qz_contests set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' where id = v_대회[3];
  alter table public.qz_contests enable trigger qz_contests_guard;

  v_응시 := (public.qz_start_attempt(v_1, v_대회[1]) ->> 'attempt_id')::uuid;

  -- 끝난 대회에 이미 시작해 둔 응시(직접 삽입: 90분 전에 시작)
  insert into public.qz_attempts (contest_id, player_id, started_at, layout)
    select v_대회[3], v_1, now() - interval '90 minutes',
           jsonb_agg(jsonb_build_object('question_id', q.id, 'order', jsonb_build_array(4, 3, 2, 1)) order by q.created_at, q.id)
    from public.qz_questions q where q.contest_id = v_대회[3]
    returning id into v_늦은;

  -- 시험 목록: {이름, SQL, 기대}. 기대가 「성공」이면 오류 없이 끝나야 하고, 아니면 오류 메시지가 그 정규식에 맞아야 한다.
  v_테스트 := array[
    array['시작 전 대회에 새 응시', $q$select public.qz_start_attempt({P1}, {C2})$q$, '시작되기 전'],
    array['끝난 대회에 새 응시', $q$select public.qz_start_attempt({P2}, {C3})$q$, '대회가 끝나'],
    array['승인 4개', $q$select public.qz_start_attempt({P1}, {C4})$q$, '5개 이상 20개 이하'],
    array['승인 21개', $q$select public.qz_start_attempt({P1}, {C5})$q$, '5개 이상 20개 이하'],
    array['승인 20개(허용)', $q$select public.qz_start_attempt({P1}, {C6})$q$, '성공'],
    array['출제자의 자기 대회 응시', $q$select public.qz_start_attempt({A}, {C1})$q$, '자기 대회'],
    array['다른 출제자의 응시', $q$select public.qz_start_attempt({B}, {C1})$q$, '응시자만'],
    array['남의 응시 제출', $q$select public.qz_submit_attempt({P2}, {T}, '[]')$q$, '내 응시가 아닙니다'],
    array['선택지 번호 5', $q$select public.qz_submit_attempt({P1}, {T}, '[{"question_id":"x","choice":5}]')$q$, '1~4'],
    array['선택지 번호 0', $q$select public.qz_submit_attempt({P1}, {T}, '[{"question_id":"x","choice":0}]')$q$, '1~4'],
    array['선택지 번호가 글자', $q$select public.qz_submit_attempt({P1}, {T}, '[{"question_id":"x","choice":"1"}]')$q$, '1~4'],
    array['같은 문항의 답 두 번', $q$select public.qz_submit_attempt({P1}, {T}, '[{"question_id":"x","choice":1},{"question_id":"x","choice":2}]')$q$, '두 번'],
    array['직접: 시작 시각 변경', $q$update public.qz_attempts set started_at = now() - interval '1 minute' where id = {T}$q$, '바꿀 수 없습니다'],
    array['직접: 섞기 값 변경', $q$update public.qz_attempts set layout = '[]' where id = {T}$q$, '바꿀 수 없습니다'],
    array['직접: 이탈 횟수 2 늘리기', $q$update public.qz_attempts set leave_count = 2 where id = {T}$q$, '1씩만'],
    array['직접: 응시 삭제', $q$delete from public.qz_attempts where id = {T}$q$, '지울 수 없습니다'],
    array['직접: 중복 응시 삽입', $q$insert into public.qz_attempts (contest_id, player_id, layout) values ({C1}, {P1}, '[]')$q$, 'qz_attempts_once_uq'],
    array['직접: 출제자 응시 삽입', $q$insert into public.qz_attempts (contest_id, player_id, layout) values ({C1}, {A}, '[]')$q$, '자기 대회'],
    array['이탈 기록(내 응시)', $q$select public.qz_record_leave({P1}, {T})$q$, '성공'],
    array['남의 응시에 이탈 기록', $q$select public.qz_record_leave({P2}, {T})$q$, '기록할 수 없습니다'],
    array['다른 출제자의 응시 목록', $q$select * from public.qz_setter_attempts({B}, {C1})$q$, '자기 대회만'],
    array['응시자의 응시 목록', $q$select * from public.qz_setter_attempts({P1}, {C1})$q$, '출제자만']
  ];

  foreach v_표 slice 1 in array v_테스트 loop
    v_sql := v_표[2];
    v_sql := replace(v_sql, '{A}', quote_literal(v_a));
    v_sql := replace(v_sql, '{B}', quote_literal(v_b));
    v_sql := replace(v_sql, '{P1}', quote_literal(v_1));
    v_sql := replace(v_sql, '{P2}', quote_literal(v_2));
    v_sql := replace(v_sql, '{T}', quote_literal(v_응시));
    for i in reverse array_length(v_대회, 1)..1 loop
      v_sql := replace(v_sql, '{C' || i::text || '}', quote_literal(v_대회[i]));
    end loop;
    begin
      execute v_sql;
      if v_표[3] = '성공' then
        v_통과 := v_통과 + 1;
        v_결과 := v_결과 || E'✓ ' || v_표[1] || E' → 성공\n';
      else
        v_실패 := v_실패 + 1;
        v_결과 := v_결과 || E'✗ ' || v_표[1] || E' → 거부되지 않음 ← 문제\n';
      end if;
    exception when others then
      get stacked diagnostics v_메시지 = message_text;
      if v_표[3] <> '성공' and v_메시지 ~ v_표[3] then
        v_통과 := v_통과 + 1;
        v_결과 := v_결과 || E'✓ ' || v_표[1] || E' → ' || v_메시지 || E'\n';
      else
        v_실패 := v_실패 + 1;
        v_결과 := v_결과 || E'✗ ' || v_표[1] || E' → ' || v_메시지 || E' ← 문제(기대: ' || v_표[3] || E')\n';
      end if;
    end;
  end loop;

  -- 이어 풀기: 다시 불러도 같은 응시(공고 2.2절 4번)
  v_값 := ((public.qz_start_attempt(v_1, v_대회[1]) ->> 'attempt_id')::uuid = v_응시)::text
    || '/' || (public.qz_start_attempt(v_1, v_대회[3]) ->> 'resumed');
  if v_값 = 'true/true' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 다시 시작하면 같은 응시, 끝난 대회에서도 기존 응시는 돌려줌\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 이어 풀기 결과가 다름(' || v_값 || E') ← 문제\n';
  end if;

  -- 응시 화면: 문항 5개, 정답 없음
  v_화면 := public.qz_attempt_view(v_1, v_대회[1]);
  v_값 := jsonb_array_length(v_화면 -> 'questions')::text || '/' || (v_화면::text ~ 'correct|evidence|criterion')::text
    || '/' || (v_화면 ->> 'leave_count');
  if v_값 = '5/false/1' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 응시 화면: 문항 5개, 정답·근거 없음, 이탈 1회\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 응시 화면이 기대와 다름(' || v_값 || E') ← 문제\n';
  end if;

  -- 제출: 3개 맞힘
  select jsonb_agg(jsonb_build_object('question_id', e.item ->> 'question_id', 'choice', q.correct_choice)) into v_답
    from (select x.item from jsonb_array_elements(v_화면 -> 'questions') with ordinality as x(item, ord) where x.ord <= 3) e
    join public.qz_questions q on q.id = (e.item ->> 'question_id')::uuid;
  v_값 := public.qz_submit_attempt(v_1, v_응시, v_답)::text;
  if (v_값::jsonb ->> 'late') = 'false' and (v_값::jsonb ->> 'score') = '3' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 정시 제출: 점수 3\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 정시 제출 결과가 다름(' || v_값 || E') ← 문제\n';
  end if;

  v_테스트 := array[
    array['두 번째 제출', $q$select public.qz_submit_attempt({P1}, {T}, '[]')$q$, '이미 냈음'],
    array['직접: 제출한 점수 변경', $q$update public.qz_attempts set score = 5 where id = {T}$q$, '이미 낸 응시'],
    array['직접: 답 수정', $q$update public.qz_responses set choice = 1 where attempt_id = {T}$q$, '바꾸거나 지울 수 없습니다'],
    array['직접: 답 삭제', $q$delete from public.qz_responses where attempt_id = {T}$q$, '바꾸거나 지울 수 없습니다'],
    array['직접: 제출 뒤 답 추가', $q$insert into public.qz_responses (attempt_id, question_id, choice) select {T}, id, 1 from public.qz_questions where contest_id = {C6} limit 1$q$, '답을 더할 수 없습니다'],
    array['제출한 응시에 이탈 기록', $q$select public.qz_record_leave({P1}, {T})$q$, '기록할 수 없습니다']
  ];
  foreach v_표 slice 1 in array v_테스트 loop
    v_sql := replace(replace(replace(v_표[2], '{P1}', quote_literal(v_1)), '{T}', quote_literal(v_응시)), '{C6}', quote_literal(v_대회[6]));
    begin
      execute v_sql;
      v_실패 := v_실패 + 1;
      v_결과 := v_결과 || E'✗ ' || v_표[1] || E' → 거부되지 않음 ← 문제\n';
    exception when others then
      get stacked diagnostics v_메시지 = message_text;
      if v_메시지 ~ v_표[3] then
        v_통과 := v_통과 + 1;
        v_결과 := v_결과 || E'✓ ' || v_표[1] || E' → ' || v_메시지 || E'\n';
      else
        v_실패 := v_실패 + 1;
        v_결과 := v_결과 || E'✗ ' || v_표[1] || E' → ' || v_메시지 || E' ← 문제(기대: ' || v_표[3] || E')\n';
      end if;
    end;
  end loop;

  -- 끝난 뒤(정답 공개 뒤) 재진입과 늦은 제출(공고 2.2절 5번)
  v_화면 := public.qz_attempt_view(v_1, v_대회[3]);
  v_값 := jsonb_array_length(v_화면 -> 'questions')::text
    || '/' || public.qz_submit_attempt(v_1, v_늦은,
         jsonb_build_array(jsonb_build_object('question_id', v_화면 -> 'questions' -> 0 ->> 'question_id', 'choice', 1)))::text
    || '/' || (select count(*) from public.qz_leaderboard(v_대회[3]))::text;
  if v_값 = '5/{"late": true, "score": 0}/0' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 정답 공개 뒤에도 문항 5개, 제출은 지각 0점, 순위표에 없음\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 늦은 제출 결과가 다름(' || v_값 || E') ← 문제\n';
  end if;

  -- 300초 경계: 정각은 정시, 1마이크로초 넘으면 지각
  insert into public.qz_attempts (contest_id, player_id, started_at, layout)
    values (v_대회[9], v_1, now() - interval '5 minutes', '[]') returning id into v_q;
  v_값 := public.qz_submit_attempt(v_1, v_q, '[]') ->> 'late';
  insert into public.qz_attempts (contest_id, player_id, started_at, layout)
    values (v_대회[9], v_2, now() - interval '5 minutes' - interval '1 microsecond', '[]') returning id into v_q;
  v_값 := v_값 || '/' || (public.qz_submit_attempt(v_2, v_q, '[]') ->> 'late');
  if v_값 = 'false/true' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 300초 정각은 정시, 300초+1마이크로초는 지각\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 300초 경계가 다름(' || v_값 || E') ← 문제\n';
  end if;

  -- 내 답안: 정답 공개 전에는 본문과 정답이 없다
  v_화면 := public.qz_my_answers(v_1, v_대회[1]);
  v_값 := (v_화면 ->> 'revealed') || '/' || (select bool_and(r ->> 'body' is null and r ->> 'correct_text' is null) from jsonb_array_elements(v_화면 -> 'rows') as r)::text;
  alter table public.qz_contests disable trigger qz_contests_guard;
  update public.qz_contests set starts_at = now() - interval '1 hour', ends_at = now() - interval '5 minutes' where id = v_대회[1];
  alter table public.qz_contests enable trigger qz_contests_guard;
  v_화면 := public.qz_my_answers(v_1, v_대회[1]);
  v_값 := v_값 || '/' || (v_화면 ->> 'revealed') || '/' || (select bool_and(r ->> 'body' is not null and r ->> 'correct_text' is not null) from jsonb_array_elements(v_화면 -> 'rows') as r)::text;
  if v_값 = 'false/true/true/true' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 내 답안: 공개 전에는 본문·정답 없음, 종료+5분 정각부터 있음\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 내 답안의 공개 시점이 다름(' || v_값 || E') ← 문제\n';
  end if;

  -- 순위표: 300초까지만, 초 단위 버림, 같은 점수·시간은 같은 순위
  insert into public.qz_attempts (contest_id, player_id, started_at, submitted_at, score, layout) values
    (v_대회[7], v_1, now() - interval '1 hour', now() - interval '1 hour' + interval '299.999999 seconds', 3, '[]'),
    (v_대회[7], v_2, now() - interval '1 hour', now() - interval '1 hour' + interval '300 seconds', 3, '[]'),
    (v_대회[7], v_3, now() - interval '1 hour', now() - interval '1 hour' + interval '300.000001 seconds', 5, '[]'),
    (v_대회[8], v_2, now() - interval '1 hour', now() - interval '1 hour' + interval '100.9 seconds', 4, '[]'),
    (v_대회[8], v_1, now() - interval '1 hour', now() - interval '1 hour' + interval '100.1 seconds', 4, '[]'),
    (v_대회[8], v_3, now() - interval '1 hour', now() - interval '1 hour' + interval '50 seconds', 2, '[]');
  select string_agg(l.rank::text || ':' || l.display_name || ':' || l.score::text || ':' || l.elapsed::text, ' ' order by l.rank, l.elapsed, l.display_name)
    into v_값 from public.qz_leaderboard(v_대회[7]) as l;
  v_값 := v_값 || ' | ' || (select string_agg(l.rank::text || ':' || l.display_name || ':' || l.score::text || ':' || l.elapsed::text, ' ' order by l.rank, l.display_name)
    from public.qz_leaderboard(v_대회[8]) as l);
  if v_값 = '1:응시자1:3:299 2:응시자2:3:300 | 1:응시자1:4:100 1:응시자2:4:100 3:응시자3:2:50' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 순위표: 300초 넘으면 제외, 소수 버림, 1·1·3\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 순위표가 다름(' || v_값 || E') ← 문제\n';
  end if;

  -- 권한(DESIGN 4.1절): public의 모든 함수를 조회한다(qz_로 거르지 않는다)
  select string_agg(p.proname::text, ', ' order by p.proname) into v_값
    from pg_proc p where p.pronamespace = 'public'::regnamespace
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  if v_값 is null then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ public의 어떤 함수도 anon과 authenticated가 실행할 수 없음\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ anon 또는 authenticated가 실행할 수 있는 함수: ' || v_값 || E' ← 문제\n';
  end if;

  select string_agg(p.proname::text, ', ' order by p.proname) into v_값
    from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('service_role', p.oid, 'execute');
  if v_값 = 'qz_approval_violations, qz_attempt_view, qz_contests_public, qz_create_contest, qz_create_profile, qz_delete_contest, qz_delete_question, qz_leaderboard, qz_my_answers, qz_normalize, qz_record_leave, qz_save_question, qz_save_source, qz_set_approval, qz_setter_attempts, qz_start_attempt, qz_submit_attempt, qz_update_contest' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ service_role의 실행 목록이 기대와 같음(트리거 함수는 없음)\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ service_role의 실행 목록이 기대와 다름: ' || coalesce(v_값, '(없음)') || E' ← 문제\n';
  end if;

  select string_agg(t.relname || ':' || t.역할 || ':' || t.권한, ' ' order by t.relname, t.역할, t.권한) into v_값
  from (
    select c.relname::text as relname, r.역할, p.권한
    from pg_class c
      cross join (values ('anon'), ('authenticated'), ('service_role')) as r(역할)
      cross join (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) as p(권한)
    where c.relnamespace = 'public'::regnamespace and c.relname in ('qz_attempts', 'qz_responses')
      and has_table_privilege(r.역할, c.oid, p.권한)
  ) t;
  if v_값 = 'qz_attempts:service_role:select' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 새 두 테이블의 권한은 service_role의 qz_attempts select 하나뿐\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 테이블 권한이 기대와 다름: ' || coalesce(v_값, '(없음)') || E' ← 문제\n';
  end if;

  select string_agg(c.relname::text || '(rls=' || c.relrowsecurity::text || ',force=' || c.relforcerowsecurity::text || ',정책='
         || (select count(*) from pg_policies pp where pp.schemaname = 'public' and pp.tablename = c.relname)::text || ')', ' ' order by c.relname) into v_값
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('qz_attempts', 'qz_responses');
  v_결과 := v_결과 || E'· RLS: ' || v_값 || E'\n';

  raise exception '%', E'qz:확인:모두 롤백됨(데이터는 바뀌지 않았다).\n'
    || '통과 ' || v_통과::text || '개, 실패 ' || v_실패::text || E'개\n' || v_결과
    || E'기대: 실패 0개, RLS는 두 테이블 모두 rls=true,force=true,정책=0';
end;
$$;
