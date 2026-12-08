// P 시험의 공통 도구.
import { test as 기본시험, type Locator } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { 저장소루트 } from "./env";

export { expect } from "@playwright/test";

// 실패하면 전체 화면을 report/evidence/<번호>/에 남긴다(TEST-PLAN 9.2절).
// `@계정` 시험은 입력 칸의 이메일이 찍힐 수 있어 남기지 않는다.
export const test = 기본시험.extend<{ 실패화면: void }>({
  실패화면: [
    async ({ page }, 사용, 정보) => {
      await 사용();
      if (정보.status === 정보.expectedStatus || 정보.tags.includes("@계정")) return;
      if (page.url() === "about:blank") return;
      const 폴더 = join(저장소루트, "report", "evidence", process.env.EVIDENCE_ID || "e2e");
      mkdirSync(폴더, { recursive: true });
      const 이름 = 정보.title.replace(/[^0-9A-Za-z가-힣-]+/g, "_").slice(0, 40);
      const 시각 = new Date().toISOString().replace(/[:.]/g, "-");
      const 파일 = join(폴더, `fail-${이름}-${시각}.png`);
      await page.screenshot({ path: 파일, fullPage: true });
      console.log(`실패 화면 저장: ${파일}`);
    },
    { auto: true },
  ],
});

export function 계정값(이름: string): string {
  const 값 = process.env[이름];
  if (!값) throw new Error(`${이름}이(가) 비어 있습니다. .env.local에 값을 넣고 다시 돌리세요.`);
  return 값;
}

// Playwright의 오류 기록에는 채우려던 값이 실리므로, 오류를 값 없는 문구로 바꾼다.
export async function 숨겨서채우기(칸: Locator, 값: string, 칸이름: string) {
  try {
    await 칸.fill(값, { timeout: 15_000 });
  } catch {
    throw new Error(`${칸이름} 칸을 채우지 못했습니다(값은 기록하지 않음).`);
  }
}
