// 키에 HTTP 머리글에 쓸 수 없는 글자가 섞였을 때를 실제 fetch로 재현한다(REVIEW-LOG 사례 7). 가짜 키를 쓴다.
// 사용법: npx vitest run -c tests/checks/ai-live.vitest.config.mts ai-bad-key
import { describe, it, expect } from "vitest";
import { 초안만들기 } from "@/lib/ai";

describe("쓸 수 없는 글자가 든 키(가짜)", () => {
  it("실패 이유와 서버 로그를 그대로 보여 준다", async () => {
    // 화면에서 가려 보여 주는 키를 복사하면 말줄임표(U+2026) 한 글자가 섞일 수 있다.
    const 가짜키 = `sk-or-v1-fake${String.fromCharCode(0x2026)}fake`;
    const 시작 = Date.now();
    const 결과 = await 초안만들기("가상의 자료. 모래섬에는 등대가 세 개 있다.", { 키: 가짜키 });
    console.log(JSON.stringify({ 결과, 걸린초: (Date.now() - 시작) / 1000 }));
    expect(결과.성공).toBe(false);
  });
});
