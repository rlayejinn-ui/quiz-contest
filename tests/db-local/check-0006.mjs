// 확인용 SQL(db/checks/0006_attempts_check.sql)을 로컬 Postgres에서 먼저 돌려 보는 실행기.
// 사용자가 운영 DB에서 돌리기 전에 문법과 기대 결과를 확인하려는 것이다(필요: npm install --no-save @electric-sql/pglite).
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const 저장소 = fileURLToPath(new URL("../..", import.meta.url)).replace(/[\\/]$/, "");
const db = new PGlite();
await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create table auth.users (id uuid primary key);`);
for (const 파일 of ["0001_profiles", "0003_contests", "0004_normalize_definer", "0005_normalize_escapes", "0006_attempts"]) {
  await db.exec(fs.readFileSync(`${저장소}/db/migrations/${파일}.sql`, "utf8"));
}
for (const [이름, 역할] of [["출제자1", "setter"], ["출제자2", "setter"], ["응시자1", "player"], ["응시자2", "player"], ["응시자3", "player"]]) {
  const u = (await db.query(`insert into auth.users values (gen_random_uuid()) returning id`)).rows[0].id;
  await db.query(`select qz_create_profile($1,$2,$3)`, [u, 이름, 역할]);
}
try {
  await db.exec(fs.readFileSync(`${저장소}/db/checks/0006_attempts_check.sql`, "utf8"));
  console.log("오류 없이 끝남(롤백되지 않음) ← 문제");
  process.exit(1);
} catch (e) {
  console.log(e.message);
}
const 남음 = (await db.query(`select (select count(*) from qz_contests)::int c, (select count(*) from qz_attempts)::int a, (select count(*) from qz_responses)::int r`)).rows[0];
console.log("롤백 뒤 행수", JSON.stringify(남음));
const 트리거 = (await db.query(`select tgenabled from pg_trigger where tgname='qz_contests_guard'`)).rows[0];
console.log("롤백 뒤 qz_contests_guard 상태", JSON.stringify(트리거));
