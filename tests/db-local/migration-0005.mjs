// 로컬 Postgres(PGlite)에서 「붙여 넣으며 U+2028, U+2029가 빠진 0003」을 흉내 내고 0005 전후를 비교한다.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { 정규화 } from "../../src/lib/normalize.ts";

const 저장소 = process.env.REPO ?? process.cwd();
const db = new PGlite();
const 파일 = (이름) => fs.readFileSync(`${저장소}/db/migrations/${이름}`, "utf8");

await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create table auth.users (id uuid primary key);`);
await db.exec(파일("0001_profiles.sql"));
await db.exec(파일("0003_contests.sql").replace(/[\u2028\u2029]/g, ""));
await db.exec(파일("0004_normalize_definer.sql"));

const 문자들 = [
  0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x20, 0xa0, 0x1680, 0x2000, 0x2005, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000,
  0xfeff, 0x85, 0x180e, 0x200b,
];
async function 다른글자들() {
  const 다른것 = [];
  await db.exec("set role service_role");
  for (const 코드 of 문자들) {
    const 문자 = String.fromCodePoint(코드);
    // 역슬래시, u, v 같은 보통 글자가 공백으로 잘못 처리되지 않는지도 함께 본다.
    const 글 = `${문자}v가u${String.fromCharCode(92)}u2028${문자}${문자}나n${문자}`;
    const 값 = (await db.query(`select qz_normalize($1) as 값`, [글])).rows[0].값;
    if (값 !== 정규화(글)) 다른것.push(`U+${코드.toString(16).padStart(4, "0")}`);
  }
  await db.exec("reset role");
  return 다른것.join(",") || "(없음)";
}
const 상태 = async () =>
  (await db.query(`select prosecdef, has_function_privilege('service_role', oid, 'execute') as s,
     has_function_privilege('anon', oid, 'execute') as a from pg_proc where proname = 'qz_normalize'`)).rows[0];

let 실패 = 0;
function 확인(이름, 얻은것, 기대) {
  const 맞음 = 얻은것 === 기대;
  if (!맞음) 실패 += 1;
  console.log(`${맞음 ? "✓" : "✗"} ${이름} → ${얻은것}`);
}
확인("0005 전에 TS와 다른 글자", await 다른글자들(), "U+2028,U+2029");
await db.exec(파일("0005_normalize_escapes.sql"));
확인("0005 뒤에 TS와 다른 글자", await 다른글자들(), "(없음)");
const 뒤 = await 상태();
확인("0005 뒤 security definer, service_role 실행, anon 실행", `${뒤.prosecdef},${뒤.s},${뒤.a}`, "true,true,false");
확인("0005 파일은 보통 글자와 한글뿐", String(/[\u0080-ÿ\u1680\u180e\u2000-\u206f\u3000\ufeff]/.test(파일("0005_normalize_escapes.sql"))), "false");
console.log(실패 === 0 ? "실패 0개" : `실패 ${실패}개`);
process.exit(실패 === 0 ? 0 : 1);
