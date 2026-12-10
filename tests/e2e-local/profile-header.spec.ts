// E-01~E-03(TEST-PLAN 2.6절): 위쪽의 표시 이름과 역할(DESIGN 9.4절).
// 서버 액션 응답의 갱신 표시를 함께 출력해 위쪽이 다시 그려지는 조건을 증거에 남긴다.
import { expect, test, type Page } from "@playwright/test";
import { 표지 } from "../../src/lib/testids";

const 표시이름 = "깃허브출제자";
const 기대글 = `${표시이름} (출제자)`;

function 서버액션기록(page: Page, 시험: string) {
  page.on("response", async (응답) => {
    const 요청 = 응답.request();
    if (요청.method() !== "POST" || !요청.headers()["next-action"]) return;
    const 머리 = await 응답.allHeaders();
    console.log(
      JSON.stringify({
        시험,
        서버액션_요청경로: new URL(응답.url()).pathname,
        상태: 응답.status(),
        "x-action-revalidated": 머리["x-action-revalidated"] ?? "(없음)",
        "x-action-redirect": 머리["x-action-redirect"] ?? "(없음)",
        쿠키를_씀: "set-cookie" in 머리,
      }),
    );
  });
}

async function 새계정으로_프로필까지(page: Page) {
  await page.goto("/");
  await page.getByTestId(표지.깃허브로그인).click();
  // 인증 왕복 → /auth/callback → 첫 화면 → 프로필이 없으므로 역할 선택 화면
  await page.waitForURL("**/profile/setup");
  await expect(page.getByTestId(표지.로그아웃)).toBeVisible();
  await page.getByRole("radio", { name: /출제자/ }).check();
  await page.getByLabel("표시 이름").fill(표시이름);
  await page.getByRole("button", { name: "시작하기" }).click();
  await page.waitForURL((주소) => 주소.pathname === "/");
  await expect(page.getByRole("heading", { name: "대회 목록" })).toBeVisible();
}

test("E-01 프로필을 만든 직후, 새로고침 없이 위쪽에 이름과 역할이 보인다", async ({ page }) => {
  서버액션기록(page, "E-01");
  await 새계정으로_프로필까지(page);
  await expect(page.getByRole("navigation")).toContainText(기대글);
});

test("E-02 대조: 같은 흐름 뒤 새로고침하면 위쪽에 이름과 역할이 보인다", async ({ page }) => {
  await 새계정으로_프로필까지(page);
  await page.reload();
  await expect(page.getByRole("navigation")).toContainText(기대글);
});

test("E-03 이메일 로그인 직후에는 이름이 보이고 로그아웃 직후에는 사라진다", async ({ page }) => {
  서버액션기록(page, "E-03");
  await page.goto("/login");
  await page.getByTestId(표지.로그인이메일).fill("player@fake.test");
  await page.getByTestId(표지.로그인비밀번호).fill("fake-password");
  await page.getByTestId(표지.로그인제출).click();
  await expect(page.getByRole("navigation")).toContainText("시험응시자 (응시자)");

  await page.getByTestId(표지.로그아웃).click();
  await expect(page.getByTestId(표지.로그인제출)).toBeVisible();
  await expect(page.getByRole("navigation")).not.toContainText("시험응시자");
});
