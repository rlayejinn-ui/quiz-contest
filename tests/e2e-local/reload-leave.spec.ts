// 새로 고침은 화면 이탈이 아니다(FR-33 「다른 탭이나 창으로 옮겨 감」).
// 새로 고침 때는 요청이 서버에 닿을 수도, 끊길 수도 있어서, 서버 값이 아니라 브라우저가 기록을 보내려 했는지를 센다.
import { expect, test, type Page } from "@playwright/test";
import { 표지 } from "../../src/lib/testids";

const 칸 = "시험:이탈전송";
const 신호칸 = "시험:신호";

async function 응시시작(page: Page) {
  await page.goto("/login");
  await page.getByTestId(표지.로그인이메일).fill("player@fake.test");
  await page.getByTestId(표지.로그인비밀번호).fill("fake-password");
  await page.getByTestId(표지.로그인제출).click();
  await expect(page.getByTestId(표지.로그아웃)).toBeVisible();
  const 응답 = await page.request.post("http://127.0.0.1:54399/test/seed", { data: { title: "[시험] 새로 고침" } });
  const 대회 = (await 응답.json()).contest_id;
  await page.goto(`/contests/${대회}`);
  await page.getByTestId(표지.응시시작).click();
  await page.waitForURL("**/attempt");
}

const 읽기 = (page: Page, 이름: string) =>
  page.evaluate((키) => JSON.parse(sessionStorage.getItem(키) ?? "[]") as string[], 이름);

test("새로 고침해도 이탈 기록을 보내지 않는다", async ({ page }) => {
  // 서버 액션 요청(Next-Action 머리글)이 시작될 때마다 sessionStorage에 남긴다. 새로 고침 뒤에도 읽을 수 있다.
  await page.addInitScript(
    ([전송칸, 이벤트칸]) => {
      const 남기기 = (키: string, 값: string) => {
        const 목록 = JSON.parse(sessionStorage.getItem(키) ?? "[]");
        목록.push(값);
        sessionStorage.setItem(키, JSON.stringify(목록));
      };
      const 원래 = window.fetch;
      window.fetch = (입력, 설정) => {
        if (new Headers(설정?.headers).has("next-action")) 남기기(전송칸, String(설정?.body));
        return 원래(입력, 설정);
      };
      window.addEventListener("blur", () => 남기기(이벤트칸, "blur"));
      window.addEventListener("pagehide", () => 남기기(이벤트칸, "pagehide"));
      document.addEventListener("visibilitychange", () => 남기기(이벤트칸, document.visibilityState));
    },
    [칸, 신호칸],
  );
  await 응시시작(page);

  // 대조: 창이 흐려지면 기록을 한 번 보낸다. 이 확인이 통과해야 아래의 「0번」에 뜻이 있다.
  await page.evaluate((키) => sessionStorage.removeItem(키), 칸);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect.poll(async () => (await 읽기(page, 칸)).length).toBe(1);
  await expect(page.getByText("응시 화면을 1번 벗어났습니다.")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));

  // 본 확인: 새로 고침 다섯 번
  await page.evaluate(([a, b]) => [a, b].forEach((키) => sessionStorage.removeItem(키)), [칸, 신호칸]);
  for (let i = 0; i < 5; i += 1) {
    await page.reload();
    await expect(page.getByTestId(표지.답제출)).toBeEnabled();
    await page.waitForTimeout(1500);
  }
  console.log("새로 고침 5번 동안의 신호:", JSON.stringify(await 읽기(page, 신호칸)));
  console.log("새로 고침 5번 동안 보내려 한 기록:", (await 읽기(page, 칸)).length);
  expect(await 읽기(page, 칸)).toHaveLength(0);
});
