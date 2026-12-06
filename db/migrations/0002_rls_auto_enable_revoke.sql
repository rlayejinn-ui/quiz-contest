-- 마이그레이션 0002: Supabase가 만든 rls_auto_enable()의 실행 권한 회수
-- 적용 방법: Supabase 대시보드의 SQL Editor에 이 파일 전체를 붙여 넣고 한 번 실행한다(PLAN 7.1절).
-- 기준 문서: docs/DESIGN.md 4.1절(「qz_가 아닌 public 함수도 닫는다」)
--
-- 배경: 「새 테이블에 RLS 자동 켜기」 설정이 public.rls_auto_enable()(소유자 postgres, security definer)을 만들고
-- 이벤트 트리거 ensure_rls가 새 테이블이 생길 때마다 이 함수를 부른다. 함수에 권한이 따로 없어서 기본값대로
-- PUBLIC, 곧 anon과 authenticated가 /rest/v1/rpc/rls_auto_enable로 부를 수 있었다(get_advisors의 WARN 2건).
-- 이벤트 트리거가 도는 데는 이 실행 권한이 필요 없다고 알려져 있으나, 적용 뒤에 새 테이블에 RLS가 실제로 켜지는지를
-- db/checks/0002_rls_auto_enable_check.sql(전부 롤백)로 확인한다.
--
-- 함수가 없는 프로젝트(그 설정을 켜지 않은 곳)에서도 오류 없이 지나가도록 있을 때만 회수한다.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
