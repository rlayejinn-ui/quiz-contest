// H-14 열린 리다이렉트(TEST-PLAN 7절). 실제 인증 코드가 없는 요청이라 로그인 실패 갈래를 본다.
// 로그인에 성공하는 갈래는 tests/e2e-local/redirect.spec.ts(E-04)가 본다.
import { 앱출처 } from "./env";
import { expect, test } from "./fixtures";

const 바깥값 = ["//evil.example", "https://evil.example", "/\\evil.example", "javascript:alert(document.domain)"];

for (const 값 of 바깥값) {
  for (const [설명, 코드] of [
    ["코드 없음", ""],
    ["틀린 코드", "&code=h14-invalid-code"],
  ]) {
    test(`H-14 next=${값} (${설명})`, async ({ page, request }) => {
      const 경로 = `/auth/callback?next=${값}${코드}`;

      const 응답 = await request.get(경로, { maxRedirects: 0 });
      const 위치 = 응답.headers()["location"] ?? "";
      console.log(`${경로} → ${응답.status()} Location: ${위치}`);
      expect(응답.status()).toBeGreaterThanOrEqual(300);
      expect(응답.status()).toBeLessThan(400);
      const 도착 = new URL(위치, 앱출처);
      expect(도착.origin).toBe(앱출처);
      expect(도착.pathname + 도착.search).toBe("/login?error=github");

      // 브라우저로 열어도 바깥으로 요청이 나가지 않는다.
      const 바깥요청: string[] = [];
      page.on("request", (요청) => {
        if (new URL(요청.url()).hostname.endsWith("evil.example")) 바깥요청.push(요청.url());
      });
      await page.goto(경로);
      expect(new URL(page.url()).origin).toBe(앱출처);
      expect(바깥요청).toEqual([]);
    });
  }
}
