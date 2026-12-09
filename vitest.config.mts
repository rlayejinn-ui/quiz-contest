import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// 순수 함수 시험(V)만 여기서 돌린다. tests/ 아래의 SQL·Playwright 시험은 따로 돌린다(TEST-PLAN 2.5절).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // server-only는 서버 밖에서 가져오면 오류를 내므로, 시험에서는 빈 모듈로 바꾼다.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
