import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// DB 수준 시험(S)만 여기서 돌린다(TEST-PLAN 2.5절의 `npm run test:db`).
// 키 값은 `.env.local`에서 읽는다. 저장소에는 값이 없고, 시험 코드는 값을 출력하지 않는다.
// 시험에 필요한 이름만 골라 넘긴다.
const 필요한이름 = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
];

function 환경값읽기(): Record<string, string> {
  let 읽은값: Record<string, string> = {};
  try {
    읽은값 = parseEnv(readFileSync(".env.local", "utf8")) as Record<string, string>;
  } catch {
    // 파일이 없으면 프로세스 환경 변수만 쓴다(시험 코드가 값이 없으면 멈춘다).
  }
  const 결과: Record<string, string> = {};
  for (const 이름 of 필요한이름) {
    const 값 = 읽은값[이름] ?? process.env[이름];
    if (값) 결과[이름] = 값;
  }
  return 결과;
}

export default defineConfig({
  test: {
    include: ["tests/db/**/*.test.ts"],
    environment: "node",
    env: 환경값읽기(),
    testTimeout: 30_000,
    // 한 파일 안의 시험은 위에서 아래로 차례로 돈다(앞 시험이 만든 상태를 뒤 시험이 본다).
    fileParallelism: false,
    // 요청마다 찍은 응답 원문이 증거 파일에 그대로 남도록 콘솔 출력을 가로채지 않고 자세히 보인다.
    disableConsoleIntercept: true,
    reporters: ["verbose"],
  },
});
