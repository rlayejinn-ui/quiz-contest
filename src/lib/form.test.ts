import { describe, expect, it } from "vitest";
import { 글자로읽기, 식별자로읽기, 정수로읽기 } from "./form";

describe("글자로읽기", () => {
  it("글자는 그대로, 그 밖에는 빈 글자", () => {
    expect(글자로읽기("가나다")).toBe("가나다");
    expect(글자로읽기(null)).toBe("");
    expect(글자로읽기(undefined)).toBe("");
    expect(글자로읽기(new File(["x"], "a.txt"))).toBe("");
  });
});

describe("식별자로읽기", () => {
  it("uuid 모양만 받는다", () => {
    expect(식별자로읽기(" 123e4567-e89b-12d3-a456-426614174000 ")).toBe("123e4567-e89b-12d3-a456-426614174000");
    expect(식별자로읽기("123E4567-E89B-12D3-A456-426614174000")).not.toBeNull();
  });
  it("모양이 틀리면 null", () => {
    for (const 값 of ["", "abc", "123e4567-e89b-12d3-a456-42661417400", "123e4567e89b12d3a456426614174000", "1; drop table qz_contests", null]) {
      expect(식별자로읽기(값)).toBeNull();
    }
  });
});

describe("정수로읽기", () => {
  it("정수 글자를 숫자로", () => {
    expect(정수로읽기("2")).toBe(2);
    expect(정수로읽기(" 4 ")).toBe(4);
    expect(정수로읽기("0")).toBe(0);
    expect(정수로읽기("-1")).toBe(-1);
  });
  it("정수가 아니면 null", () => {
    for (const 값 of ["", " ", "2.5", "1e1", "abc", "2a", "０", "99999999999999999999", null, undefined]) {
      expect(정수로읽기(값)).toBeNull();
    }
  });
});
