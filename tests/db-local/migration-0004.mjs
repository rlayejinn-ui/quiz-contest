// 로컬 Postgres(PGlite)에서 0004 전후로 service_role의 qz_normalize 직접 호출을 비교한다.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";

const 저장소 = process.env.REPO ?? process.cwd();
const db = new PGlite();
const 파일 = (이름) => fs.readFileSync(`${저장소}/db/migrations/${이름}`, "utf8");

await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create table auth.users (id uuid primary key);`);
await db.exec(파일("0001_profiles.sql"));
await db.exec(파일("0003_contests.sql"));

let 실패 = 0;
async function 부르기(역할) {
  await db.exec(`set role ${역할}`);
  try {
    return (await db.query(`select qz_normalize($1) as 값`, ["  가 \n 나  "])).rows[0].값;
  } catch (오류) {
    return 오류.message;
  } finally {
    await db.exec("reset role");
  }
}
function 확인(이름, 얻은것, 기대) {
  const 맞음 = 얻은것 === 기대;
  if (!맞음) 실패 += 1;
  console.log(`${맞음 ? "✓" : "✗"} ${이름} → ${얻은것}`);
}

확인("0004 전 service_role", await 부르기("service_role"), "permission denied for function qz_trim");
await db.exec(파일("0004_normalize_definer.sql"));
확인("0004 뒤 service_role", await 부르기("service_role"), "가 나");
확인("0004 뒤 anon", await 부르기("anon"), "permission denied for function qz_normalize");
확인("0004 뒤 authenticated", await 부르기("authenticated"), "permission denied for function qz_normalize");
console.log(실패 === 0 ? "실패 0개" : `실패 ${실패}개`);
process.exit(실패 === 0 ? 0 : 1);
