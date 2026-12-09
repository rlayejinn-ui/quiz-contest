-- 확인용 SQL: 마이그레이션 0003(대회, 자료, 문항)의 규칙이 실제 DB에서 동작하는가
-- 실행 방법: SQL Editor(postgres 역할)에 이 파일 전체를 붙여 넣고 한 번 실행한다.
--   Windows PowerShell 5.1에서 복사할 때는 -Encoding UTF8을 붙인다(PLAN 7.1절의 SQL 복사 명령 메모).
-- 이 SQL은 끝에서 일부러 오류를 내서 안에서 한 일을 전부 되돌린다. 결과는 빨간 오류 문구에 나온다.
--   - 오류 문구가 「qz:확인:」으로 시작하면 정상 실행이다. 그 뒤의 내용을 읽는다.
--   - 다른 오류가 나오면 확인에 실패한 것이다(그 오류를 그대로 알려 준다).
-- 채점용 프로필(출제자1, 출제자2, 응시자1)을 쓰지만 안에서 만든 대회와 문항은 모두 롤백되어 남지 않는다.
-- 시계를 돌릴 수 없어서, 「시작한 대회」는 대회 트리거를 잠깐 끄고 시작 시각을 과거로 바꿔 만든다(이것도 롤백된다).
-- 문구에 사용자 번호와 이메일은 싣지 않는다.
do $$
declare
  v_a       uuid;   -- 출제자1
  v_b       uuid;   -- 출제자2
  v_p       uuid;   -- 응시자1
  v_c       uuid;   -- 시작 전 대회
  v_d       uuid;   -- 그 대회의 초안 문항
  v_v       uuid;   -- 그 대회의 승인한 문항
  v_s       uuid;   -- 시작한 대회
  v_sd      uuid;   -- 시작한 대회의 초안 문항
  v_sv      uuid;   -- 시작한 대회의 승인한 문항
  v_del     uuid;   -- 지울 대회
  v_자료    text := '서울은 대한민국의 수도이다. 한강은 서울을 가로질러 흐른다.';
  v_표      text[];
  v_테스트  text[];
  v_sql     text;
  v_메시지  text;
  v_통과    integer := 0;
  v_실패    integer := 0;
  v_결과    text := '';
  v_값      text;
begin
  select user_id into v_a from public.qz_profiles where display_name = '출제자1';
  select user_id into v_b from public.qz_profiles where display_name = '출제자2';
  select user_id into v_p from public.qz_profiles where display_name = '응시자1';
  if v_a is null or v_b is null or v_p is null then
    raise exception '채점용 프로필(출제자1, 출제자2, 응시자1)을 찾지 못했습니다';
  end if;

  -- 준비: 정상 흐름(여기서 오류가 나면 0003이 제대로 적용되지 않은 것이다)
  v_c := public.qz_create_contest(v_a, '[확인] 시작 전 대회', now() + interval '60 minutes', now() + interval '90 minutes', v_자료);
  v_d := public.qz_save_question(v_a, v_c, null, '확인용 본문', array['서울', '부산', '대구', '광주'], 1, null,
                                 '서울은 대한민국의 수도이다.', '확인용 자료');
  v_v := public.qz_save_question(v_a, v_c, null, '확인용 승인 본문', array['서울', '부산', '대구', '광주'], 1, null,
                                 '한강은 서울을 가로질러 흐른다.', '확인용 자료');
  perform public.qz_set_approval(v_a, v_v, true);

  v_s := public.qz_create_contest(v_a, '[확인] 시작한 대회', now() + interval '60 minutes', now() + interval '90 minutes', v_자료);
  v_sd := public.qz_save_question(v_a, v_s, null, '시작 뒤 초안', array['서울', '부산', '대구', '광주'], 1, null,
                                  '서울은 대한민국의 수도이다.', '확인용 자료');
  v_sv := public.qz_save_question(v_a, v_s, null, '시작 뒤 승인', array['서울', '부산', '대구', '광주'], 1, null,
                                  '서울은 대한민국의 수도이다.', '확인용 자료');
  perform public.qz_set_approval(v_a, v_sv, true);
  -- 시작한 대회로 만든다(롤백됨)
  alter table public.qz_contests disable trigger qz_contests_guard;
  update public.qz_contests set starts_at = now() - interval '1 minute', ends_at = now() + interval '20 minutes' where id = v_s;
  alter table public.qz_contests enable trigger qz_contests_guard;

  v_del := public.qz_create_contest(v_a, '[확인] 지울 대회', now() + interval '60 minutes', now() + interval '90 minutes', v_자료);
  perform public.qz_save_question(v_a, v_del, null, '지울 문항', array['서울', '부산', '대구', '광주'], 1, null,
                                  '서울은 대한민국의 수도이다.', '확인용 자료');

  -- 시험 목록: {이름, SQL, 기대}. 기대가 「성공」이면 오류 없이 끝나야 하고, 아니면 오류 메시지가 그 정규식에 맞아야 한다.
  -- SQL 안의 {A}, {B}, {P}, {C}, {D}, {V}, {S}, {SD}, {SV}, {DEL}은 위에서 만든 번호로 바뀐다.
  v_테스트 := array[
    -- 개최 규칙
    array['응시자의 개최', $q$select public.qz_create_contest({P}, 't', now()+interval '60 minutes', now()+interval '90 minutes', '')$q$, '출제자만 대회를 열 수 있습니다'],
    array['길이 5분 59초', $q$select public.qz_create_contest({A}, 't', now()+interval '60 minutes', now()+interval '65 minutes 59 seconds', '')$q$, '6분 이상'],
    array['길이 24시간 1초', $q$select public.qz_create_contest({A}, 't', now()+interval '60 minutes', now()+interval '60 minutes'+interval '24 hours 1 second', '')$q$, '24시간 이하'],
    array['과거 시작', $q$select public.qz_create_contest({A}, 't', now()-interval '5 seconds', now()+interval '30 minutes', '')$q$, '지금보다 뒤'],
    array['길이 정확히 6분(허용)', $q$select public.qz_create_contest({A}, 't', now()+interval '60 minutes', now()+interval '66 minutes', '')$q$, '성공'],
    array['길이 정확히 24시간(허용)', $q$select public.qz_create_contest({A}, 't', now()+interval '60 minutes', now()+interval '60 minutes'+interval '24 hours', '')$q$, '성공'],
    array['자료 20001자', $q$select public.qz_create_contest({A}, 't', now()+interval '60 minutes', now()+interval '90 minutes', repeat('가', 20001))$q$, '20000자 이하'],
    array['직접 삽입: 과거 시작(트리거)', $q$insert into public.qz_contests (setter_id, title, starts_at, ends_at) values ({A}, 't', now()-interval '1 minute', now()+interval '10 minutes')$q$, '지금보다 뒤'],
    array['직접 삽입: 길이 5분(제약)', $q$insert into public.qz_contests (setter_id, title, starts_at, ends_at) values ({A}, 't', now()+interval '60 minutes', now()+interval '65 minutes')$q$, 'qz_contests_length_chk'],
    -- 소유와 역할
    array['남의 자료 저장', $q$select public.qz_save_source({B}, {C}, 'x')$q$, '자기 대회만'],
    array['남의 대회에 문항 저장', $q$select public.qz_save_question({B}, {C}, null, '본문', array['a','b','c','d'], 1, null, null, null)$q$, '자기 대회만'],
    array['응시자의 문항 저장', $q$select public.qz_save_question({P}, {C}, null, '본문', array['a','b','c','d'], 1, null, null, null)$q$, '출제자만 할 수 있습니다'],
    array['남의 문항 승인', $q$select public.qz_set_approval({B}, {D}, true)$q$, '자기 대회만'],
    array['남의 문항 삭제', $q$select public.qz_delete_question({B}, {D})$q$, '자기 대회만'],
    array['남의 대회 삭제', $q$select public.qz_delete_contest({B}, {C})$q$, '자기 대회만'],
    -- 승인 규칙 4가지(함수)
    array['승인 (a) 최상급 + 판단 기준 없음', $q$select public.qz_set_approval({A}, public.qz_save_question({A}, {C}, null, '가장 큰 도시는?', array['서울','부산','대구','광주'], 1, null, '서울은 대한민국의 수도이다.', '출처'), true)$q$, '문항 [0-9]+번: 최상급 표현이 있어 판단 기준이 필요합니다'],
    array['승인 (b) 근거 문장이 자료에 없음', $q$select public.qz_set_approval({A}, public.qz_save_question({A}, {C}, null, '본문', array['서울','부산','대구','광주'], 1, null, '자료에 없는 문장', '출처'), true)$q$, '근거 문장이 자료에 없습니다'],
    array['승인 (c) 근거의 출처 없음', $q$select public.qz_set_approval({A}, public.qz_save_question({A}, {C}, null, '본문', array['서울','부산','대구','광주'], 1, null, '서울은 대한민국의 수도이다.', '  '), true)$q$, '근거의 출처가 비어 있습니다'],
    array['승인 (d) 선택지 2개가 같음(공백만 다름)', $q$select public.qz_set_approval({A}, public.qz_save_question({A}, {C}, null, '본문', array['서울','부  산',' 부 산 ','광주'], 1, null, '서울은 대한민국의 수도이다.', '출처'), true)$q$, '선택지 4개가 서로 달라야 합니다'],
    array['승인 (e) 근거를 한 글자 바꿈', $q$select public.qz_set_approval({A}, public.qz_save_question({A}, {C}, null, '본문', array['서울','부산','대구','광주'], 1, null, '서울은 대한민국의 수도입니다.', '출처'), true)$q$, '근거 문장이 자료에 없습니다'],
    array['승인 (f) 근거의 공백·줄바꿈만 다름(통과해야 함)', $q$select public.qz_set_approval({A}, public.qz_save_question({A}, {C}, null, '본문', array['서울','부산','대구','광주'], 1, null, E'한강은   서울을\n가로질러 흐른다.', '출처'), true)$q$, '성공'],
    array['승인 (g) 최상급 + 판단 기준 있음(통과해야 함)', $q$select public.qz_set_approval({A}, public.qz_save_question({A}, {C}, null, '가장 큰 도시는?', array['서울','부산','대구','광주'], 1, '2020년 인구 기준', '서울은 대한민국의 수도이다.', '출처'), true)$q$, '성공'],
    -- 직접 쓰기로 승인 규칙 우회(트리거)
    array['직접 삽입: 승인 상태', $q$insert into public.qz_questions (contest_id, body, choices, correct_choice, approved, evidence, evidence_source) values ({C}, '본문', array['a','b','c','d'], 1, true, '서울은 대한민국의 수도이다.', '출처')$q$, '새 문항은 초안으로만'],
    array['직접 갱신: 위반 문항을 승인으로', $q$update public.qz_questions set approved = true, evidence = '자료에 없는 문장' where id = {D}$q$, '근거 문장이 자료에 없습니다'],
    array['직접 갱신: 승인 문항의 선택지를 같게', $q$update public.qz_questions set choices = array['a','a','b','c'] where id = {V}$q$, '선택지 4개가 서로 달라야'],
    array['직접 갱신: 승인 문항의 근거를 지움', $q$update public.qz_questions set evidence = null where id = {V}$q$, '근거 문장이 비어 있습니다'],
    array['자료 저장: 승인 문항의 근거가 사라짐', $q$select public.qz_save_source({A}, {C}, '전혀 다른 자료')$q$, '승인한 문항의 근거 문장이 새 자료에 없습니다'],
    array['직접 갱신: 자료를 비움', $q$update public.qz_contest_sources set source_text = '' where contest_id = {C}$q$, '승인한 문항의 근거 문장이 새 자료에 없습니다'],
    array['직접 삭제: 자료 행', $q$delete from public.qz_contest_sources where contest_id = {C}$q$, '자료는 지울 수 없습니다'],
    -- 시작한 대회: 함수
    array['시작 뒤 대회 수정', $q$select public.qz_update_contest({A}, {S}, '새 제목', now()+interval '60 minutes', now()+interval '90 minutes')$q$, '대회가 시작되어'],
    array['시작 뒤 대회 삭제', $q$select public.qz_delete_contest({A}, {S})$q$, '대회가 시작되어'],
    array['시작 뒤 자료 저장', $q$select public.qz_save_source({A}, {S}, 'x')$q$, '대회가 시작되어'],
    array['시작 뒤 문항 추가', $q$select public.qz_save_question({A}, {S}, null, '본문', array['a','b','c','d'], 1, null, null, null)$q$, '대회가 시작되어'],
    array['시작 뒤 문항 수정', $q$select public.qz_save_question({A}, {S}, {SD}, '본문', array['a','b','c','d'], 1, null, null, null)$q$, '대회가 시작되어'],
    array['시작 뒤 문항 삭제', $q$select public.qz_delete_question({A}, {SD})$q$, '대회가 시작되어'],
    array['시작 뒤 승인', $q$select public.qz_set_approval({A}, {SD}, true)$q$, '대회가 시작되어'],
    array['시작 뒤 승인 취소', $q$select public.qz_set_approval({A}, {SV}, false)$q$, '대회가 시작되어'],
    -- 시작한 대회: 함수를 거치지 않은 직접 쓰기(트리거)
    array['시작 뒤 직접: 제목 수정', $q$update public.qz_contests set title = '바꿈' where id = {S}$q$, '대회가 시작되어'],
    array['시작 뒤 직접: 시각 수정', $q$update public.qz_contests set ends_at = ends_at + interval '1 minute' where id = {S}$q$, '대회가 시작되어'],
    array['시작 뒤 직접: 대회 삭제', $q$delete from public.qz_contests where id = {S}$q$, '대회가 시작되어'],
    array['시작 뒤 직접: 자료 수정', $q$update public.qz_contest_sources set source_text = 'x' where contest_id = {S}$q$, '대회가 시작되어 자료'],
    array['시작 뒤 직접: 문항 삽입', $q$insert into public.qz_questions (contest_id, body, choices, correct_choice) values ({S}, '본문', array['a','b','c','d'], 1)$q$, '대회가 시작되어 문항'],
    array['시작 뒤 직접: 정답 수정', $q$update public.qz_questions set correct_choice = 2 where id = {SV}$q$, '대회가 시작되어 문항'],
    array['시작 뒤 직접: 문항 삭제', $q$delete from public.qz_questions where id = {SV}$q$, '대회가 시작되어 문항'],
    array['시작 뒤 직접: 승인 취소', $q$update public.qz_questions set approved = false where id = {SV}$q$, '대회가 시작되어 문항'],
    -- 시작 전 대회 삭제는 허용되고 자료와 문항이 함께 지워진다
    array['시작 전 대회 삭제(허용)', $q$select public.qz_delete_contest({A}, {DEL})$q$, '성공']
  ];

  foreach v_표 slice 1 in array v_테스트 loop
    v_sql := v_표[2];
    v_sql := replace(v_sql, '{A}', quote_literal(v_a));
    v_sql := replace(v_sql, '{B}', quote_literal(v_b));
    v_sql := replace(v_sql, '{P}', quote_literal(v_p));
    v_sql := replace(v_sql, '{C}', quote_literal(v_c));
    v_sql := replace(v_sql, '{D}', quote_literal(v_d));
    v_sql := replace(v_sql, '{V}', quote_literal(v_v));
    v_sql := replace(v_sql, '{SD}', quote_literal(v_sd));
    v_sql := replace(v_sql, '{SV}', quote_literal(v_sv));
    v_sql := replace(v_sql, '{S}', quote_literal(v_s));
    v_sql := replace(v_sql, '{DEL}', quote_literal(v_del));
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

  -- 삭제 뒤: 자료와 문항도 함께 사라졌는가
  select (select count(*) from public.qz_contests where id = v_del)
       + (select count(*) from public.qz_contest_sources where contest_id = v_del)
       + (select count(*) from public.qz_questions where contest_id = v_del) into v_값;
  if v_값::int = 0 then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 대회를 지우면 자료와 문항도 함께 사라짐\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 대회를 지웠는데 자료나 문항이 남음(' || v_값 || E'개) ← 문제\n';
  end if;

  -- 시작한 대회가 그대로인가
  select (select count(*) from public.qz_questions where contest_id = v_s)::text
      || '/' || (select approved::text from public.qz_questions where id = v_sv)
      || '/' || (select source_text = v_자료 from public.qz_contest_sources where contest_id = v_s)::text into v_값;
  if v_값 = '2/true/true' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 시작한 대회의 문항 2개, 승인 상태, 자료가 거부된 시도 뒤에도 그대로\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 시작한 대회가 바뀜(' || v_값 || E') ← 문제\n';
  end if;

  -- 대회 단계 경계(시각은 DB의 now()로만 판정)
  v_값 := public.qz_contest_stage(now() + interval '1 second', now() + interval '7 minutes')
    || '/' || public.qz_contest_stage(now(), now() + interval '6 minutes')
    || '/' || public.qz_contest_stage(now() - interval '6 minutes', now())
    || '/' || public.qz_contest_stage(now() - interval '11 minutes', now() - interval '4 minutes 59 seconds')
    || '/' || public.qz_contest_stage(now() - interval '11 minutes', now() - interval '5 minutes');
  if v_값 = 'upcoming/running/running/ended/revealed' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 대회 단계 경계(시작 1초 전, 시작 정각, 종료 정각, 종료+5분 1초 전, 종료+5분 정각) = ' || v_값 || E'\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 대회 단계 경계가 기대와 다름(' || v_값 || E') ← 문제\n';
  end if;

  -- 목록 함수: 단계로 거르지 않고 이메일과 사용자 번호가 없는가
  select count(*)::text into v_값 from public.qz_contests_public() where title like '[확인]%';
  if v_값::int = 2 then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 목록 함수가 시작 전 대회와 시작한 대회를 모두 돌려줌(시험 중 만든 [확인] 대회 2개: 시작 전 1개, 시작한 1개. 지운 대회는 제외)\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 목록 함수가 돌려준 [확인] 대회가 ' || v_값 || E'개(기대 2개) ← 문제\n';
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
  v_결과 := v_결과 || E'· service_role이 실행할 수 있는 public 함수: ' || coalesce(v_값, '(없음)') || E'\n';
  if v_값 = 'qz_approval_violations, qz_contests_public, qz_create_contest, qz_create_profile, qz_delete_contest, qz_delete_question, qz_normalize, qz_save_question, qz_save_source, qz_set_approval, qz_update_contest' then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ service_role의 실행 목록이 기대와 같음(도우미 함수와 트리거 함수는 없음)\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ service_role의 실행 목록이 기대와 다름 ← 문제\n';
  end if;

  select string_agg(t.relname::text || ':' || t.권한, ' ' order by t.relname, t.권한) into v_값
  from (
    select c.relname, p.권한
    from pg_class c cross join (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) as p(권한)
    where c.relnamespace = 'public'::regnamespace and c.relname in ('qz_contests', 'qz_contest_sources', 'qz_questions')
      and (
        has_table_privilege('anon', c.oid, p.권한) or has_table_privilege('authenticated', c.oid, p.권한)
        or (has_table_privilege('service_role', c.oid, p.권한) and p.권한 <> 'select')
      )
  ) t;
  if v_값 is null then
    v_통과 := v_통과 + 1;
    v_결과 := v_결과 || E'✓ 세 테이블에서 anon, authenticated는 권한이 없고 service_role은 select뿐\n';
  else
    v_실패 := v_실패 + 1;
    v_결과 := v_결과 || E'✗ 기대보다 많은 테이블 권한: ' || v_값 || E' ← 문제\n';
  end if;

  select string_agg(c.relname::text || '(rls=' || c.relrowsecurity || ',force=' || c.relforcerowsecurity || ',정책='
         || (select count(*) from pg_policies pp where pp.schemaname = 'public' and pp.tablename = c.relname) || ')', ' ' order by c.relname) into v_값
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('qz_contests', 'qz_contest_sources', 'qz_questions');
  v_결과 := v_결과 || E'· RLS: ' || v_값 || E'\n';

  raise exception '%', E'qz:확인:모두 롤백됨(데이터는 바뀌지 않았다).\n'
    || '통과 ' || v_통과 || '개, 실패 ' || v_실패 || E'개\n' || v_결과
    || E'기대: 실패 0개, RLS는 세 테이블 모두 rls=true,force=true,정책=0';
end;
$$;
