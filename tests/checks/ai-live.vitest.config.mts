// 실제 OpenRouter를 부르는 확인(자동 시험에 넣지 않는다). 사용법: npx vitest run -c tests/checks/ai-live.vitest.config.mts ai-live
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../../src", import.meta.url)),
      "server-only": fileURLToPath(new URL("../stubs/server-only.ts", import.meta.url)),
    },
  },
  test: { include: ["tests/checks/ai-*.test.ts"], environment: "node", testTimeout: 70_000, disableConsoleIntercept: true },
});
