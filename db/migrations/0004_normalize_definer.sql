-- 마이그레이션 0004: qz_normalize를 service_role이 직접 부를 수 있게 한다.
-- 적용 방법: Supabase SQL Editor(postgres 역할)에 이 파일 전체를 붙여 넣고 한 번 실행한다.
--
-- 왜: 0003은 qz_normalize의 실행 권한을 service_role에 줬지만, 이 함수가 부르는 qz_trim의 권한은 회수했다.
-- 함수가 호출자 권한으로 돌아서 직접 부르면 「permission denied for function qz_trim」이 났다.
-- 함수 주인(postgres) 권한으로 돌게 바꾼다. qz_trim의 권한은 계속 아무에게도 주지 않는다.
-- search_path는 0003에서 이미 public, pg_temp로 고정했다.
alter function public.qz_normalize(text) security definer;
