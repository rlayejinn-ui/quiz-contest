import { afterEach, describe, expect, it, vi } from "vitest";
import { 데이터베이스오류를문구로, 막힘, 실패 } from "./result";

afterEach(() => vi.restoreAllMocks());

describe("result 문구", () => {
  it("막힘과 실패는 정해진 낱말로 시작한다", () => {
    expect(막힘("로그인이 필요합니다")).toBe("막힘: 로그인이 필요합니다");
    expect(실패("잠시 뒤 다시 시도하세요")).toBe("실패: 잠시 뒤 다시 시도하세요");
  });
});

describe("데이터베이스오류를문구로", () => {
  it("qz:막힘:사유 예외를 「막힘: 사유」로 바꾼다", () => {
    expect(데이터베이스오류를문구로({ message: "qz:막힘:이미 프로필이 있어 역할을 다시 고를 수 없습니다" })).toBe(
      "막힘: 이미 프로필이 있어 역할을 다시 고를 수 없습니다",
    );
  });

  it("그 밖의 오류는 상세를 화면에 내지 않고 실패로 바꾼다", () => {
    const 기록 = vi.spyOn(console, "error").mockImplementation(() => {});
    const 문구 = 데이터베이스오류를문구로({
      message: 'permission denied for table qz_profiles',
      code: "42501",
    });
    expect(문구).toBe("실패: 잠시 뒤 다시 시도하세요");
    expect(문구).not.toContain("qz_profiles");
    expect(기록).toHaveBeenCalledOnce();
  });

  it("오류 값이 비어 있어도 실패로 바꾼다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(데이터베이스오류를문구로(null)).toBe("실패: 잠시 뒤 다시 시도하세요");
    expect(데이터베이스오류를문구로(undefined)).toBe("실패: 잠시 뒤 다시 시도하세요");
  });
});
