import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// 순수 함수 시험(V)만 여기서 돌린다. tests/ 아래의 SQL·Playwright 시험은 따로 돌린다(TEST-PLAN 2.5절).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
