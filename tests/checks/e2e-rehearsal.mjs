// P 시험 코드의 예행연습(TEST-PLAN 2.2절): 로컬 앱 + 가짜 Supabase + 가짜 계정으로 tests/e2e를 돌린다.
// 시험 코드가 동작하는지만 본다. 배포 앱의 판정이 아니다. 실제 키와 계정은 쓰지 않는다.
// 사용법: node tests/checks/e2e-rehearsal.mjs
// 끝나면 로컬 빌드에 가짜 주소가 남으므로 `npm run build`를 다시 한다.
import { spawn, spawnSync } from "node:child_process";

const 환경 = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54399",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-publishable-key",
  SUPABASE_SECRET_KEY: "fake-secret-key",
  OPENROUTER_API_KEY: "",
  FAKE_SUPABASE_PORT: "54399",
  APP_URL: "http://localhost:3100",
  TEST_SETTER1_EMAIL: "setter@fake.test",
  TEST_SETTER1_PASSWORD: "fake-password",
  TEST_PLAYER1_EMAIL: "player@fake.test",
};

function 실행(명령줄) {
  console.log(`\n$ ${명령줄}`);
  return spawnSync(명령줄, { shell: true, stdio: "inherit", env: 환경 }).status ?? -1;
}

async function 열릴때까지(주소) {
  for (let 번 = 0; 번 < 60; 번 += 1) {
    if (await fetch(주소).then((응답) => 응답.ok, () => false)) return;
    await new Promise((끝) => setTimeout(끝, 1000));
  }
  throw new Error(`열리지 않음: ${주소}`);
}

const 서버들 = [];
let 실패 = 0;
try {
  if (실행("npm run build") !== 0) throw new Error("빌드 실패");
  서버들.push(spawn(process.execPath, ["tests/e2e-local/fake-supabase.mjs"], { env: 환경, stdio: "ignore" }));
  서버들.push(
    spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", "3100"], {
      env: 환경,
      stdio: "ignore",
    }),
  );
  await 열릴때까지("http://127.0.0.1:54399/health");
  await 열릴때까지("http://localhost:3100/login");
  if (실행("npm run test:e2e") !== 0) 실패 += 1;
  if (실행("npm run test:e2e:login") !== 0) 실패 += 1;
} finally {
  for (const 서버 of 서버들) 서버.kill();
}
console.log(`\n예행연습 판정: ${실패 === 0 ? "통과" : `실패 ${실패}묶음`}`);
process.exit(실패 === 0 ? 0 : 1);
