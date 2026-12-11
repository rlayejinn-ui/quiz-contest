-- public 스키마의 구조 지문(종류마다 개수와 md5). 읽기만 한다. 운영 DB와 db/schema.sql로 만든 DB에서 같은 값이어야 한다.
with 받는이 as (
  select 0::oid as oid, 'public'::text as 이름 union all select oid, rolname::text from pg_roles
),
항목 as (
  select '함수' as kind,
    p.proname::text || '(' || pg_get_function_arguments(p.oid) || ') -> ' || pg_get_function_result(p.oid)
    || ' ' || l.lanname::text || ' ' || p.provolatile::text || ' ' || p.prosecdef::text
    || ' ' || coalesce(array_to_string(p.proconfig, ';'), '') || ' ' || md5(replace(p.prosrc, E'\r', ''))
    || ' 실행:' || coalesce((select string_agg(r.이름, ',' order by r.이름) from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         join 받는이 r on r.oid = a.grantee where a.grantee <> p.proowner), '-') as v
  from pg_proc p join pg_language l on l.oid = p.prolang
  where p.pronamespace = 'public'::regnamespace and p.proname <> 'rls_auto_enable'
  union all
  select '열', c.relname::text || '.' || a.attnum::text || ' ' || a.attname::text || ' ' || format_type(a.atttypid, a.atttypmod)
    || ' ' || a.attnotnull::text || ' ' || coalesce(pg_get_expr(d.adbin, d.adrelid), '-')
  from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  union all
  -- 제약은 괄호를 빼고 비교한다. BETWEEN으로 쓴 검사식을 내보낸 글로 다시 읽으면 AND 괄호 묶음만 달라진다(뜻은 같다).
  select '제약', c.relname::text || ' ' || k.conname::text || ' ' || translate(pg_get_constraintdef(k.oid), '()', '')
  from pg_constraint k join pg_class c on c.oid = k.conrelid
  where c.relnamespace = 'public'::regnamespace and k.contype <> 'n'
  union all
  select '인덱스', pg_get_indexdef(i.indexrelid)
  from pg_index i join pg_class c on c.oid = i.indrelid
  where c.relnamespace = 'public'::regnamespace
  union all
  select '트리거', pg_get_triggerdef(g.oid) || ' ' || g.tgenabled::text
  from pg_trigger g join pg_class c on c.oid = g.tgrelid
  where c.relnamespace = 'public'::regnamespace and not g.tgisinternal
  union all
  select '테이블 보안', c.relname::text || ' ' || c.relrowsecurity::text || ' ' || c.relforcerowsecurity::text
    || ' 정책:' || (select count(*) from pg_policy po where po.polrelid = c.oid)::text
    || ' 권한:' || coalesce((select string_agg(r.이름 || '=' || a.privilege_type, ',' order by r.이름, a.privilege_type)
         from aclexplode(c.relacl) a join 받는이 r on r.oid = a.grantee where a.grantee <> c.relowner), '-')
    || ' 설명:' || coalesce(obj_description(c.oid, 'pg_class'), '-')
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
)
select kind, count(*)::int as n, md5(string_agg(v, E'\n' order by v collate "C")) as md5
from 항목 group by kind order by kind collate "C";
