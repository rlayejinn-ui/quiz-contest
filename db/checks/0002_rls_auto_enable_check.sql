-- 확인용 SQL: 0002 적용 뒤에도 새 테이블에 RLS가 자동으로 켜지는가
-- 실행 방법: SQL Editor(postgres 역할)에 이 파일 전체를 붙여 넣고 한 번 실행한다.
-- 이 SQL은 끝에서 일부러 오류를 내서 안에서 한 일을 전부 되돌린다. 결과는 빨간 오류 문구에 나온다.
--   - 오류 문구가 「qz:확인:」으로 시작하면 정상 실행이다. 그 뒤의 내용을 읽는다.
--   - 다른 오류가 나오면 확인에 실패한 것이다(그 오류를 그대로 알려 준다).
-- 임시 테이블 qz_tmp_rls_check, qz_tmp_rls_check2는 되돌려지므로 남지 않는다. 기존 데이터는 건드리지 않는다.
-- public 스키마에 테이블을 만들 수 있는 역할은 postgres뿐이라(has_schema_privilege로 확인) postgres로만 시험한다.
do $$
declare
  v_anon         boolean;
  v_auth         boolean;
  v_service      boolean;
  v_owner        boolean;
  v_acl          text;
  v_rls1         boolean;
  v_rls2         boolean;
  v_이벤트트리거 text;
  v_결과         text;
begin
  -- ① 실행 권한(0002를 적용했다면 anon, authenticated, service_role은 거짓, postgres는 참)
  v_anon    := has_function_privilege('anon', 'public.rls_auto_enable()', 'execute');
  v_auth    := has_function_privilege('authenticated', 'public.rls_auto_enable()', 'execute');
  v_service := has_function_privilege('service_role', 'public.rls_auto_enable()', 'execute');
  v_owner   := has_function_privilege('postgres', 'public.rls_auto_enable()', 'execute');
  select coalesce(proacl::text, '(비어 있음)') into v_acl
    from pg_proc where oid = 'public.rls_auto_enable()'::regprocedure;
  -- evtname은 name, evtenabled는 "char" 형이라 ||에 그대로 넣으면 연산자가 모호하다(42725). ::text로 바꿔 잇는다.
  select string_agg(evtname::text || '=' || evtenabled::text, ', ') into v_이벤트트리거
    from pg_event_trigger where evtfoid = 'public.rls_auto_enable()'::regprocedure;

  -- ② 새 테이블을 두 가지 방식으로 만든다(이벤트 트리거가 CREATE TABLE과 CREATE TABLE AS를 본다)
  create table public.qz_tmp_rls_check (id int);
  create table public.qz_tmp_rls_check2 as select 1 as id;
  select relrowsecurity into v_rls1 from pg_class where oid = to_regclass('public.qz_tmp_rls_check');
  select relrowsecurity into v_rls2 from pg_class where oid = to_regclass('public.qz_tmp_rls_check2');

  -- ③ 결과를 오류 문구로 돌려주며 ②에서 만든 테이블을 포함해 모두 되돌린다
  v_결과 := E'qz:확인:모두 롤백됨(데이터는 바뀌지 않았다).\n'
    || '실행 가능 anon=' || v_anon || ', authenticated=' || v_auth
    || ', service_role=' || v_service || ', postgres=' || v_owner || E'\n'
    || '함수 권한 목록=' || v_acl || E'\n'
    || '이 함수를 부르는 이벤트 트리거=' || coalesce(v_이벤트트리거, '(없음)') || E' (O는 켜짐)\n'
    || '새 테이블(CREATE TABLE)의 RLS=' || coalesce(v_rls1::text, '(테이블 없음)') || E'\n'
    || '새 테이블(CREATE TABLE AS)의 RLS=' || coalesce(v_rls2::text, '(테이블 없음)') || E'\n'
    || '기대: anon, authenticated, service_role은 false, postgres는 true, 두 새 테이블의 RLS는 true';
  raise exception '%', v_결과;
end;
$$;
