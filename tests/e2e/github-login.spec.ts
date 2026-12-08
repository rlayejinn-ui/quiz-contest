// F-7 깃허브 로그인 단추가 깃허브 인증으로 이어지는지(TEST-PLAN 3절).
// 인증 뒤 배포 주소로 돌아오는 것은 사용자가 직접 확인한다. 여기서는 로그인하지 않는다.
import { 로컬앱인가 } from "./env";
import { expect, test } from "./fixtures";

for (const 경로 of ["/", "/login"]) {
  test(`F-7 ${경로}의 깃허브 로그인 단추가 github.com으로 이동`, async ({ page }) => {
    test.skip(로컬앱인가, "로컬의 가짜 Supabase는 github.com으로 보내지 않는다");
    await page.goto(경로);
    await page.getByTestId("login-github").click();
    await page.waitForURL((주소) => 주소.hostname === "github.com", { timeout: 30_000, waitUntil: "commit" });
    const 도착 = new URL(page.url());
    console.log(`도착: ${도착.origin}${도착.pathname}`);
    expect(도착.hostname).toBe("github.com");
  });
}
