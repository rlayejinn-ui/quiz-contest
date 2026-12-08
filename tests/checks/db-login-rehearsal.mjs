// `npm run test:db:login` 시험 코드의 예행연습: 가짜 Supabase와 가짜 계정으로 두 번 돌린다.
//   ① 권한이 닫힌 가짜 서버 → 시험이 통과해야 한다.
//   ② 권한이 열린 가짜 서버 → 시험이 실패해야 한다(열린 권한을 잡아내는지 보는 대조).
// 실제 키와 계정은 쓰지 않는다. 사용법: node tests/checks/db-login-rehearsal.mjs
import { spawn, spawnSync } from "node:child_process";

const 환경 = {
  ...process.env,
  // 주소가 로컬이면 vitest.db.config.mts는 .env.local을 읽지 않는다.
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54399",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-publishable-key",
  SUPABASE_SECRET_KEY: "fake-secret-key",
  TEST_SETTER1_EMAIL: "setter@fake.test",
  TEST_SETTER1_PASSWORD: "fake-password",
  FAKE_SUPABASE_PORT: "54399",
};

async function 돌리기(권한열림) {
  const 서버 = spawn(process.execPath, ["tests/e2e-local/fake-supabase.mjs"], {
    env: { ...환경, FAKE_SUPABASE_OPEN: 권한열림 ? "1" : "" },
    stdio: "ignore",
  });
  try {
    for (let 번 = 0; 번 < 50; 번 += 1) {
      if (await fetch("http://127.0.0.1:54399/health").then((응답) => 응답.ok, () => false)) break;
      await new Promise((끝) => setTimeout(끝, 200));
    }
    console.log(`\n===== 가짜 서버의 권한: ${권한열림 ? "열림(실패해야 정상)" : "닫힘(통과해야 정상)"} =====`);
    return spawnSync("npm run test:db:login", { shell: true, stdio: "inherit", env: 환경 }).status;
  } finally {
    서버.kill();
    await new Promise((끝) => 서버.once("exit", 끝));
  }
}

const 닫힘 = await 돌리기(false);
const 열림 = await 돌리기(true);
const 통과 = 닫힘 === 0 && 열림 !== 0;
console.log(`\n예행연습 판정: ${통과 ? "통과" : "실패"} (닫힘 종료 코드 ${닫힘}, 열림 종료 코드 ${열림})`);
process.exit(통과 ? 0 : 1);
