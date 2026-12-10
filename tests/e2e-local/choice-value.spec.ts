// 응시 화면의 선택지 값으로 섞기 전 번호를 알 수 있으면 안 된다(공고 2.2절 7번, 2.3절 1번).
// 번호가 정답과 몰려 있으면(AI 초안은 정답이 1번에 몰렸다) 문제를 읽지 않고 맞힐 수 있다.
// 가짜 Supabase의 시험 대회는 정답이 모두 원래 2번이고, 섞는 순서는 [3, 1, 4, 2]다.
import { expect, test } from "@playwright/test";
import { 표지 } from "../../src/lib/testids";

test("선택지 값은 화면 위치일 뿐이고, 값만 보고 고르면 맞힐 수 없다", async ({ page }) => {
  await page.goto("/login");
  await page.getByTestId(표지.로그인이메일).fill("player@fake.test");
  await page.getByTestId(표지.로그인비밀번호).fill("fake-password");
  await page.getByTestId(표지.로그인제출).click();
  await expect(page.getByTestId(표지.로그아웃)).toBeVisible();
  const 응답 = await page.request.post("http://127.0.0.1:54399/test/seed", { data: { title: "[시험] 선택지 값" } });
  const 대회 = (await 응답.json()).contest_id;
  await page.goto(`/contests/${대회}`);
  await page.getByTestId(표지.응시시작).click();
  await page.waitForURL("**/attempt");
  await expect(page.getByTestId(표지.답제출)).toBeEnabled();

  const 문항 = page.getByTestId(표지.응시문항);
  await expect(문항).toHaveCount(5);
  const 값들 = await 문항.evaluateAll((목록) =>
    목록.map((칸) => [...칸.querySelectorAll("input")].map((입력) => 입력.value).join("")),
  );
  console.log("문항마다 화면 순서대로 읽은 value:", JSON.stringify(값들));

  // 문제를 읽지 않고 value="2"만 고른다
  for (let 칸 = 0; 칸 < 5; 칸 += 1) await 문항.nth(칸).locator('input[value="2"]').check();
  await page.getByTestId(표지.답제출).click();
  const 결과 = page.getByTestId(표지.결과);
  await expect(결과).toContainText("제출: 점수");
  const 점수글 = await 결과.innerText();
  console.log('value="2"만 골라 낸 결과:', 점수글);

  expect.soft(값들, "value는 화면 위치 1~4여야 한다").toEqual(Array(5).fill("1234"));
  expect(점수글, "값만 보고 골라 만점이 나오면 안 된다").not.toContain("점수 5점");
});
