-- 마이그레이션 0005: qz_trim과 qz_normalize의 공백 목록을 이스케이프(\u....)로 다시 적는다.
-- 적용 방법: Supabase SQL Editor(postgres 역할)에 이 파일 전체를 붙여 넣고 한 번 실행한다.
--
-- 왜: 0003은 공백 글자를 보이지 않는 글자 그대로 적었다. SQL Editor에 붙여 넣은 운영 DB의 함수 본문에는
-- U+2028(줄 구분)과 U+2029(문단 구분)만 빠져 있어, TypeScript 정규화와 결과가 달랐다.
-- 이스케이프로 적으면 파일에 특수 글자가 없어 붙여 넣기에서 바뀌지 않는다.
-- 정규화 규칙 자체는 0003과 같다(자바스크립트 \s와 같은 집합).
-- create or replace는 기존 실행 권한을 그대로 두지만 security definer와 search_path는 다시 적어야 한다.
create or replace function public.qz_trim(p_text text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select regexp_replace(
    coalesce(p_text, ''),
    '^[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+|[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$',
    '',
    'g'
  )
$$;

create or replace function public.qz_normalize(p_text text)
returns text
language sql
immutable
security definer
set search_path = public, pg_temp
as $$
  select public.qz_trim(
    regexp_replace(
      coalesce(p_text, ''),
      '[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+',
      ' ',
      'g'
    )
  )
$$;
