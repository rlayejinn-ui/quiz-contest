-- 마이그레이션 0001: 프로필 테이블과 접근 제한의 기본 틀
-- 적용 방법: Supabase 대시보드의 SQL Editor에 이 파일 전체를 붙여 넣고 한 번 실행한다(PLAN 7.1절).
-- 기준 문서: docs/DESIGN.md 4장(접근 제한), 5.2~5.4절(테이블, 트리거, 함수)

-- ① 앞으로 만들 객체의 기본 권한 회수 --------------------------------------
-- 이 프로젝트는 「새 테이블에 API 권한 자동 부여」를 껐지만, postgres가 만드는 새 테이블에는
-- anon, authenticated, service_role에 truncate·references·trigger·maintain(Dxtm)이 기본으로 붙는다
-- (pg_default_acl로 2026-12-06에 확인). 그래서 기본 권한 자체를 회수하고, 필요한 권한만 아래에서 명시적으로 준다.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
-- 함수는 만들면 기본으로 PUBLIC에 실행 권한이 붙으므로 기본값에서 뺀다.
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

-- ② 프로필 테이블 -----------------------------------------------------------
create table public.qz_profiles (
  -- 로그인한 사용자의 번호. 사용자를 지울 수 없게 막는다(on delete restrict).
  user_id      uuid primary key references auth.users (id) on delete restrict,
  -- 순위표에 공개되는 이름. 앞뒤 공백이 없고 길이가 1~20이어야 한다.
  display_name text not null
    constraint qz_profiles_display_name_len_chk check (
      char_length(display_name) between 1 and 20
      and display_name = btrim(display_name)
    ),
  -- 한 번 정하면 바꿀 수 없는 역할(출제자 setter, 응시자 player)
  role         text not null
    constraint qz_profiles_role_chk check (role in ('setter', 'player')),
  created_at   timestamptz not null default now()
);

comment on table public.qz_profiles is '사용자별 표시 이름과 역할(공고 2.7.3항의 필수 테이블)';

-- ③ RLS와 권한 ---------------------------------------------------------------
-- RLS를 켜고 강제한다. 정책은 만들지 않는다. 정책이 없으면 anon과 authenticated는 어떤 행도 읽거나 쓰지 못한다.
-- service_role은 RLS를 건너뛰므로 서버 코드는 그대로 동작한다.
alter table public.qz_profiles enable row level security;
alter table public.qz_profiles force row level security;

-- 정책에만 기대지 않도록 테이블 권한도 모두 회수한다.
revoke all on table public.qz_profiles from public, anon, authenticated, service_role;

-- 서버 코드(service_role)에는 읽기만 준다. 쓰기는 아래 qz_create_profile 함수만 한다.
grant select on table public.qz_profiles to service_role;

-- ④ 트리거: 역할과 사용자 번호는 바꿀 수 없고, 행은 지울 수 없다(DESIGN 5.3절) ----
create function public.qz_profiles_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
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
$$;

create trigger qz_profiles_guard
  before update or delete on public.qz_profiles
  for each row execute function public.qz_profiles_guard();

-- 트리거 함수는 직접 부를 수 없게 실행 권한을 회수한다(트리거로 도는 데는 실행 권한이 필요 없다).
revoke execute on function public.qz_profiles_guard() from public, anon, authenticated, service_role;

-- ⑤ 함수: 프로필 만들기 -------------------------------------------------------
-- 행이 없을 때만 만든다. 이미 있으면 거부하므로 역할을 다시 고를 수 없다(PRD FR-3).
-- 서버 코드가 세션에서 얻은 사용자 번호를 첫 인자로 넘긴다.
-- security definer로 두어 service_role에는 테이블 쓰기 권한을 주지 않는다(DESIGN 4.2절).
create function public.qz_create_profile(p_user uuid, p_name text, p_role text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

revoke execute on function public.qz_create_profile(uuid, text, text) from public, anon, authenticated;
grant execute on function public.qz_create_profile(uuid, text, text) to service_role;
