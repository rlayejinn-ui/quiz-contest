import { defineConfig } from "@playwright/test";

// 로컬 앱 + 가짜 Supabase 시험(E, TEST-PLAN 2.6절).
// 앱을 가짜 주소와 가짜 키로 빌드해 띄운다. 프로세스 환경 변수가 .env.local보다 우선하므로 실제 키는 쓰지 않는다.
const 앱포트 = 3100;
const 가짜포트 = 54399;
const 가짜환경 = {
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${가짜포트}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-publishable-key",
  SUPABASE_SECRET_KEY: "fake-secret-key",
  FAKE_SUPABASE_PORT: String(가짜포트),
  // AI 키는 비워 둔다. .env.local에 실제 키가 있어도 시험이 외부 AI를 부르지 않게 한다.
  OPENROUTER_API_KEY: "",
};

export default defineConfig({
  testDir: "tests/e2e-local",
  testMatch: "**/*.spec.ts",
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  // 브라우저를 내려받지 않고 PC에 설치된 Edge를 쓴다.
  use: { baseURL: `http://localhost:${앱포트}`, channel: "msedge" },
  webServer: [
    {
      command: "node tests/e2e-local/fake-supabase.mjs",
      url: `http://127.0.0.1:${가짜포트}/health`,
      env: 가짜환경,
      reuseExistingServer: false,
    },
    {
      command: `npm run build && npm run start -- --port ${앱포트}`,
      url: `http://localhost:${앱포트}/login`,
      env: 가짜환경,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
