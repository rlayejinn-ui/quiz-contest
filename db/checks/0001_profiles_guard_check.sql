-- 확인용 SQL: qz_profiles_guard 트리거가 역할 변경, 사용자 번호 변경, 삭제를 거부하는가
-- 실행 방법: SQL Editor(postgres 역할)에 이 파일 전체를 붙여 넣고 한 번 실행한다.
-- 이 SQL은 끝에서 일부러 오류를 내서 안에서 한 일을 전부 되돌린다. 결과는 빨간 오류 문구에 나온다.
--   - 오류 문구가 「qz:확인:」으로 시작하면 정상 실행이다. 그 뒤의 내용을 읽는다.
--   - 다른 오류가 나오면 확인에 실패한 것이다(그 오류를 그대로 알려 준다).
-- 대상은 채점용 프로필 중 「응시자1」 한 행이다. 거부되면 행은 바뀌지 않고, 거부되지 않더라도 끝에서 되돌려진다.
-- 문구에 사용자 번호와 이메일은 싣지 않는다.
-- postgres는 RLS를 건너뛰고(rolbypassrls) 테이블 소유자라 갱신, 삭제 권한이 있다. service_role은 권한이 없어
-- REST로는 트리거에 닿지 못하므로 이 방법으로만 트리거를 직접 시험할 수 있다.
do $$
declare
  v_번호   uuid;
  v_행수   bigint;
  v_결과   text := '';
  v_메시지 text;
begin
  select user_id into v_번호 from public.qz_profiles where display_name = '응시자1';
  if v_번호 is null then
    raise exception '응시자1 프로필을 찾지 못했습니다(채점용 프로필 5행을 먼저 확인하세요)';
  end if;

  -- 대조군: 표시 이름을 같은 값으로 갱신하는 것은 트리거가 막지 않는다(행이 보이고 트리거가 도는 것을 확인)
  update public.qz_profiles set display_name = display_name where user_id = v_번호;
  get diagnostics v_행수 = row_count;
  v_결과 := v_결과 || E'대조군(표시 이름을 같은 값으로 갱신): 갱신된 행 ' || v_행수 || E'개, 오류 없음(기대: 1개)\n';

  -- 시도 1: 역할 변경
  begin
    update public.qz_profiles set role = 'setter' where user_id = v_번호;
    get diagnostics v_행수 = row_count;
    v_결과 := v_결과 || E'역할 변경: 거부되지 않음(갱신된 행 ' || v_행수 || E'개) ← 문제\n';
  exception when others then
    get stacked diagnostics v_메시지 = message_text;
    v_결과 := v_결과 || E'역할 변경: 거부됨 → ' || v_메시지 || E'\n';
  end;

  -- 시도 2: 사용자 번호 변경(임의의 새 번호. 트리거가 외래 키 검사보다 먼저 돈다)
  begin
    update public.qz_profiles set user_id = gen_random_uuid() where user_id = v_번호;
    get diagnostics v_행수 = row_count;
    v_결과 := v_결과 || E'사용자 번호 변경: 거부되지 않음(갱신된 행 ' || v_행수 || E'개) ← 문제\n';
  exception when others then
    get stacked diagnostics v_메시지 = message_text;
    v_결과 := v_결과 || E'사용자 번호 변경: 거부됨 → ' || v_메시지 || E'\n';
  end;

  -- 시도 3: 삭제
  begin
    delete from public.qz_profiles where user_id = v_번호;
    get diagnostics v_행수 = row_count;
    v_결과 := v_결과 || E'삭제: 거부되지 않음(지워진 행 ' || v_행수 || E'개) ← 문제\n';
  exception when others then
    get stacked diagnostics v_메시지 = message_text;
    v_결과 := v_결과 || E'삭제: 거부됨 → ' || v_메시지 || E'\n';
  end;

  -- 끝: 결과를 오류 문구로 돌려주며 위에서 한 일을 모두 되돌린다
  raise exception '%', E'qz:확인:모두 롤백됨(데이터는 바뀌지 않았다).\n' || v_결과
    || '기대: 대조군은 1개, 세 시도 모두 「거부됨」이고 문구는 각각 '
    || '「qz:막힘:역할은 바꿀 수 없습니다」, 「qz:막힘:사용자 번호는 바꿀 수 없습니다」, 「qz:막힘:프로필은 지울 수 없습니다」';
end;
$$;
