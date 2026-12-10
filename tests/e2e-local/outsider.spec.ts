// 외부인(로그인하지 않은 사람)의 접근(공고 2.1절, 2.6.1항, PRD FR-43). 로컬 앱 + 가짜 Supabase.
// 대회 목록, 대회 화면은 볼 수 있어야 하고, 개최와 출제 요소는 보이지 않아야 한다.
import { expect, test } from "@playwright/test";
import { 표지 } from "../../src/lib/testids";

test("FR-43: 외부인이 첫 화면의 대회 목록에서 대회 화면으로 간다", async ({ page, browser }) => {
  // 준비: 가짜 출제자 계정으로 대회를 하나 만든다.
  const 출제자 = await browser.newPage();
  await 출제자.goto("/login");
  await 출제자.getByTestId(표지.로그인이메일).fill("setter@fake.test");
  await 출제자.getByTestId(표지.로그인비밀번호).fill("fake-password");
  await 출제자.getByTestId(표지.로그인제출).click();
  await expect(출제자.getByTestId(표지.로그아웃)).toBeVisible();
  await 출제자.goto("/contests/new");
  await 출제자.getByTestId(표지.대회제목).fill("[시험] 외부인");
  await 출제자.getByTestId(표지.대회시작).fill("2027-02-01T09:00");
  await 출제자.getByTestId(표지.대회종료).fill("2027-02-01T09:30");
  await 출제자.getByTestId(표지.대회저장).click();
  await 출제자.waitForURL(/\/contests\/[0-9a-f-]{36}$/);
  await 출제자.close();

  await page.goto("/");
  const 링크 = page.getByTestId(표지.대회링크).getByText("[시험] 외부인", { exact: true });
  await expect(링크, "로그아웃 첫 화면의 contest-link").toHaveCount(1);
  // 로그인 칸도 같은 화면에 있다.
  await expect(page.getByTestId(표지.로그인제출)).toBeVisible();
  await expect(page.getByTestId(표지.대회개최)).toHaveCount(0);
  await 링크.click();
  await page.waitForURL(/\/contests\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("[시험] 외부인");
  for (const 이름 of [표지.자료칸, 표지.문항저장, 표지.문항승인, 표지.AI초안]) {
    await expect(page.getByTestId(이름)).toHaveCount(0);
  }
  await expect(page.getByTestId(표지.결과)).toHaveCount(1);
  // 응시 목록은 출제자 영역이다(DESIGN 9.2절).
  await expect(page.getByText("응시 목록")).toHaveCount(0);
});
