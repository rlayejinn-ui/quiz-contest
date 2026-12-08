// E-04 열린 리다이렉트의 로그인 성공 갈래(TEST-PLAN 2.6절, H-14).
// 배포 앱에서는 실제 깃허브 인증 없이 이 갈래를 지날 수 없어 가짜 Supabase로 본다.
import { expect, test } from "@playwright/test";

const 경우들 = [
  { 값: "//evil.example", 도착경로: "/" },
  { 값: "https://evil.example", 도착경로: "/" },
  { 값: "/\\evil.example", 도착경로: "/" },
  { 값: "javascript:alert(document.domain)", 도착경로: "/" },
  // 대조군: 앱 안의 경로는 그대로 쓴다. next가 콜백까지 실제로 전달된다는 뜻이다.
  { 값: "/profile/setup", 도착경로: "/profile/setup" },
];

for (const { 값, 도착경로 } of 경우들) {
  test(`E-04 로그인 성공 뒤 next=${값} → ${도착경로}`, async ({ page, baseURL }) => {
    const 바깥요청: string[] = [];
    page.on("request", (요청) => {
      if (new URL(요청.url()).hostname.endsWith("evil.example")) 바깥요청.push(요청.url());
    });
    // 인증 서버가 돌려보낼 주소에 next를 붙인다.
    await page.route("**/auth/v1/authorize**", async (길) => {
      const 인증 = new URL(길.request().url());
      const 돌아올곳 = new URL(인증.searchParams.get("redirect_to")!);
      돌아올곳.searchParams.set("next", 값);
      인증.searchParams.set("redirect_to", 돌아올곳.toString());
      await 길.continue({ url: 인증.toString() });
    });

    await page.goto("/login");
    const 콜백 = page.waitForResponse((응답) => new URL(응답.url()).pathname === "/auth/callback");
    await page.getByTestId("login-github").click();
    const 응답 = await 콜백;

    const 받은주소 = new URL(응답.url());
    expect(받은주소.searchParams.get("next")).toBe(값);
    expect(받은주소.searchParams.get("code")).toBeTruthy();
    const 위치 = new URL((await 응답.allHeaders())["location"], 응답.url());
    console.log(`next=${값} → ${응답.status()} Location: ${위치.pathname}${위치.search} (출처 ${위치.origin})`);
    expect(위치.origin).toBe(new URL(baseURL!).origin);
    expect(위치.pathname + 위치.search).toBe(도착경로);
    await page.waitForLoadState();
    expect(바깥요청).toEqual([]);
  });
}
