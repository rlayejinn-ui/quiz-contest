// 접근 설정 변경 시험(PLAN 7.4절): 서버 역할(secret 키)로 qz_contest_sources를 읽어 되는지 본다.
// 읽기만 하며 내용은 출력하지 않는다. 상태 코드, 행 수, DB 오류 번호만 낸다.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const 환경 = parseEnv(readFileSync(".env.local", "utf8"));

const 응답 = await fetch(`${환경.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/qz_contest_sources?select=contest_id`, {
  headers: { apikey: 환경.SUPABASE_SECRET_KEY },
});
const 몸 = await 응답.json();
const 결과 = Array.isArray(몸) ? `행 ${몸.length}개` : `오류 ${몸.code}: ${몸.message}`;

console.log(`GET qz_contest_sources?select=contest_id (secret 키) → HTTP ${응답.status}, ${결과}`);
