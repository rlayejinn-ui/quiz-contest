// db/schema.sql 하나만으로 DB를 만들 수 있는지, 만든 결과가 운영 DB와 같은지 로컬 Postgres(PGlite)에서 본다.
// 필요: npm install --no-save @electric-sql/pglite (package.json에 더하지 않는다). 운영 DB에는 접속하지 않는다.
// 출력의 「지문」은 tests/db-local/schema-fingerprint.sql을 운영 DB에서 돌린 값과 한 줄씩 같아야 한다.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const 저장소 = fileURLToPath(new URL("../..", import.meta.url)).replace(/[\\/]$/, "");
const 읽기 = (파일) => fs.readFileSync(`${저장소}/${파일}`, "utf8");

async function 만들기() {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users (id uuid primary key);`);
  await db.exec(읽기("db/schema.sql"));
  return db;
}

const db = await 만들기();
console.log("db/schema.sql 적용 완료(오류 없음)");
for (const 행 of (await db.query(읽기("tests/db-local/schema-fingerprint.sql"))).rows) {
  console.log(`지문 | ${행.kind} | ${행.n} | ${행.md5}`);
}

// 확인 SQL(권한, 트리거, 규칙)을 schema.sql로 만든 DB에서도 돌린다. 확인 SQL은 끝에 오류를 내어 스스로 되돌린다.
for (const [파일, 사람들] of [
  ["db/checks/0003_contests_check.sql", [["출제자1", "setter"], ["출제자2", "setter"], ["응시자1", "player"]]],
  ["db/checks/0006_attempts_check.sql", [["출제자1", "setter"], ["출제자2", "setter"], ["응시자1", "player"], ["응시자2", "player"], ["응시자3", "player"]]],
]) {
  const 새 = await 만들기();
  for (const [이름, 역할] of 사람들) {
    const u = (await 새.query(`insert into auth.users values (gen_random_uuid()) returning id`)).rows[0].id;
    await 새.query(`select qz_create_profile($1,$2,$3)`, [u, 이름, 역할]);
  }
  try {
    await 새.exec(읽기(파일));
    console.log(`${파일}: 오류 없이 끝남(되돌려지지 않음) ← 문제`);
    process.exitCode = 1;
  } catch (e) {
    console.log(`${파일}:\n${e.message}`);
  }
}
