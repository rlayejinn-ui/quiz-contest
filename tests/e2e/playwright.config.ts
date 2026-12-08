// 배포 앱 시험(P, TEST-PLAN 2.5절). 로컬 가짜 Supabase 시험(E)의 설정은 저장소 맨 위의 playwright.config.ts다.
import { defineConfig } from "@playwright/test";
import { 앱주소 } from "./env";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  globalSetup: "./global-setup.ts",
  // Playwright가 실행할 때마다 비우는 폴더이므로 증거 폴더를 지정하지 않는다.
  outputDir: "../../test-results/e2e",
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: [["list"]],
  // 추적과 자동 캡처는 끈다(입력값이 남지 않게). 실패 화면은 fixtures.ts가 저장한다.
  use: { baseURL: 앱주소, channel: "msedge", trace: "off", screenshot: "off", video: "off" },
});
