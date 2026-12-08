// H-15 로그인 정보 노출(TEST-PLAN 7절). `@계정` 시험이라 배포 앱에는 사용자가 직접 돌린다(2.2절).
// 있는 계정에는 지어낸 틀린 비밀번호만 보낸다. 실제 비밀번호는 쓰지 않는다. 서버 로그는 확인하지 않는다.
import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { expect, test, 계정값, 숨겨서채우기 } from "./fixtures";

async function 틀린로그인(page: Page, 이메일: string, 비밀번호: string) {
  const 요청주소: string[] = [];
  const 콘솔: string[] = [];
  const 응답본문: Promise<string>[] = [];
  page.on("request", (요청) => 요청주소.push(요청.url()));
  page.on("console", (말) => 콘솔.push(말.text()));
  page.on("response", (응답) => {
    if (응답.request().method() === "POST") 응답본문.push(응답.text().catch(() => ""));
  });

  await page.goto("/login");
  await 숨겨서채우기(page.getByTestId("login-email"), 이메일, "이메일");
  await 숨겨서채우기(page.getByTestId("login-password"), 비밀번호, "비밀번호");
  await page.getByTestId("login-submit").click();
  const 결과칸 = page.getByTestId("result");
  await expect.poll(async () => (await 결과칸.innerText()).trim().length > 0, { timeout: 20_000 }).toBe(true);

  const 들어있나 = (글: string) =>
    [이메일, 비밀번호].some((값) => 글.includes(값) || 글.includes(encodeURIComponent(값)));
  const 본문들 = await Promise.all(응답본문);
  return {
    문구: (await 결과칸.innerText()).trim(),
    받은응답수: 본문들.length,
    샌곳: {
      주소: [page.url(), ...요청주소].some(들어있나),
      응답본문: 본문들.some(들어있나),
      화면글: 들어있나(await page.locator("body").innerText()),
      콘솔: 콘솔.some(들어있나),
    },
  };
}

test("H-15 틀린 비밀번호와 없는 이메일의 문구가 같고 입력값이 새지 않는다", { tag: "@계정" }, async ({ context }) => {
  const 틀린비밀번호 = `h15-wrong-${randomUUID()}`;
  const 경우들 = [
    { 이름: "있는 이메일 + 틀린 비밀번호", 이메일: 계정값("TEST_PLAYER1_EMAIL") },
    { 이름: "없는 이메일", 이메일: `h15-none-${randomUUID()}@example.com` },
  ];

  const 문구들: string[] = [];
  for (const 경우 of 경우들) {
    const page = await context.newPage();
    try {
      const { 문구, 받은응답수, 샌곳 } = await 틀린로그인(page, 경우.이메일, 틀린비밀번호);
      console.log(`${경우.이름}: 로그인 요청 응답 ${받은응답수}개, 입력값이 있는 곳 ${JSON.stringify(샌곳)}`);
      expect(받은응답수, "로그인 요청의 응답을 받아야 검사한 것이다").toBeGreaterThan(0);
      expect(샌곳).toEqual({ 주소: false, 응답본문: false, 화면글: false, 콘솔: false });
      console.log(`${경우.이름}: 문구 「${문구}」`);
      문구들.push(문구);
    } finally {
      // 입력 칸에 값이 남은 화면을 닫는다.
      await page.close();
    }
  }
  expect(문구들[0].startsWith("실패:")).toBe(true);
  expect(문구들[1]).toBe(문구들[0]);
});
