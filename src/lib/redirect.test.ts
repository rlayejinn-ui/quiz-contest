import { describe, expect, it } from "vitest";
import { 안전한이동경로 } from "./redirect";

describe("안전한이동경로", () => {
  it("같은 사이트 안의 경로는 그대로 쓴다", () => {
    expect(안전한이동경로("/")).toBe("/");
    expect(안전한이동경로("/contests/abc?x=1")).toBe("/contests/abc?x=1");
  });

  it("값이 없으면 기본값을 쓴다", () => {
    expect(안전한이동경로(null)).toBe("/");
    expect(안전한이동경로(undefined)).toBe("/");
    expect(안전한이동경로("")).toBe("/");
    expect(안전한이동경로(null, "/login")).toBe("/login");
  });

  it("바깥 주소는 거부한다", () => {
    expect(안전한이동경로("https://evil.example")).toBe("/");
    expect(안전한이동경로("//evil.example")).toBe("/");
    expect(안전한이동경로("/\\evil.example")).toBe("/");
    expect(안전한이동경로("evil.example")).toBe("/");
    expect(안전한이동경로("javascript:alert(1)")).toBe("/");
  });

  it("제어 문자와 역슬래시가 든 경로는 거부한다", () => {
    expect(안전한이동경로("/a\r\nLocation: https://evil.example")).toBe("/");
    expect(안전한이동경로("/a\tb")).toBe("/");
    expect(안전한이동경로("/a\\b")).toBe("/");
  });
});
