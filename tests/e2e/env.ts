// P 시험(배포 앱)의 환경. .env.local의 값으로 비어 있는 환경 변수만 채운다(TEST-PLAN 2.2절).
// 값은 어디에도 출력하지 않는다.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

export const 저장소루트 = resolve(__dirname, "../..");

const 환경파일 = resolve(저장소루트, ".env.local");
if (existsSync(환경파일)) {
  for (const [이름, 값] of Object.entries(parseEnv(readFileSync(환경파일, "utf8")))) {
    if (값 && process.env[이름] === undefined) process.env[이름] = 값;
  }
}

export const 앱주소 = (process.env.APP_URL || "https://quiz-contest-two.vercel.app").replace(/\/$/, "");
export const 앱출처 = new URL(앱주소).origin;
// 로컬 주소는 시험 코드 점검용 예행연습이다(tests/checks/e2e-rehearsal.mjs).
export const 로컬앱인가 = ["localhost", "127.0.0.1"].includes(new URL(앱주소).hostname);
