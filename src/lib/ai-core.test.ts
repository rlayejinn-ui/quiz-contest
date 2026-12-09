import { describe, expect, it } from "vitest";
import { JSON꺼내기, 모델고르기, 우선모델, 초안추출, 프롬프트만들기, type 모델정보 } from "./ai-core";

const 글모델 = (번호: string, 입력 = ["text"], 출력 = ["text"]): 모델정보 => ({ 번호, 입력, 출력 });

describe("모델고르기", () => {
  it("무료이고 출력이 글자뿐인 모델만 고르고 우선 모델을 맨 앞에 둔다", () => {
    const 목록 = [
      글모델("a/one:free"),
      글모델("b/paid"),
      글모델("c/image:free", ["text"], ["image", "text"]),
      글모델(우선모델, ["text", "image", "video"]),
      글모델("d/imageonly:free", ["image"], ["text"]),
      글모델("e/two:free"),
    ];
    expect(모델고르기(목록, 4)).toEqual([우선모델, "a/one:free", "e/two:free"]);
  });
  it("최대 개수를 넘기지 않는다", () => {
    const 목록 = ["a", "b", "c", "d", "e", "f"].map((이름) => 글모델(`${이름}/m:free`));
    expect(모델고르기(목록, 4)).toHaveLength(4);
  });
  it("우선 모델이 목록에 없으면 시도하지 않는다", () => {
    expect(모델고르기([글모델("a/one:free")], 4)).toEqual(["a/one:free"]);
  });
  it("쓸 수 있는 모델이 없으면 빈 목록", () => {
    expect(모델고르기([글모델("유료")], 4)).toEqual([]);
  });
});

const 좋은문항 = {
  body: "수도는?",
  choices: ["서울", "부산", "대구", "광주"],
  correct: 1,
  criterion: "",
  evidence: "서울은 수도이다.",
};

describe("JSON꺼내기", () => {
  it("코드 블록과 앞뒤 설명이 붙어도 JSON을 찾는다", () => {
    expect(JSON꺼내기('설명입니다\n```json\n{"a":1}\n```\n끝')).toEqual({ a: 1 });
    expect(JSON꺼내기("[1,2]")).toEqual([1, 2]);
  });
  it("JSON이 없으면 null", () => {
    expect(JSON꺼내기("그냥 글")).toBeNull();
    expect(JSON꺼내기("{깨진")).toBeNull();
  });
});

describe("초안추출", () => {
  it("형식이 맞는 문항을 꺼낸다", () => {
    const 결과 = 초안추출(JSON.stringify({ questions: [좋은문항] }));
    expect(결과).toEqual([{ 본문: "수도는?", 선택지: ["서울", "부산", "대구", "광주"], 정답: 1, 판단기준: "", 근거문장: "서울은 수도이다." }]);
  });
  it("배열만 와도 받는다", () => {
    expect(초안추출(JSON.stringify([좋은문항]))).toHaveLength(1);
  });
  it("형식이 틀린 문항은 버리고 나머지는 남긴다", () => {
    const 나쁜것들 = [
      { ...좋은문항, body: "" },
      { ...좋은문항, choices: ["a", "b", "c"] },
      { ...좋은문항, choices: ["a", "b", "c", " "] },
      { ...좋은문항, correct: 0 },
      { ...좋은문항, correct: 5 },
      { ...좋은문항, correct: "1" },
      { ...좋은문항, correct: 1.5 },
      { ...좋은문항, evidence: "" },
      { ...좋은문항, body: "가".repeat(501) },
      { ...좋은문항, choices: ["a", "가".repeat(201), "c", "d"] },
      "문자열",
      null,
    ];
    expect(초안추출(JSON.stringify({ questions: [...나쁜것들, 좋은문항] }))).toHaveLength(1);
  });
  it("JSON이 아니면 빈 목록", () => {
    expect(초안추출("모르겠습니다")).toEqual([]);
  });
  it("8개를 넘기지 않는다", () => {
    expect(초안추출(JSON.stringify({ questions: Array(12).fill(좋은문항) }))).toHaveLength(8);
  });
});

describe("프롬프트만들기", () => {
  it("자료가 들어가고, 근거를 그대로 옮기고 출처를 지어내지 말라는 규칙이 있다", () => {
    const 글 = 프롬프트만들기("자료 본문입니다");
    expect(글.사용자).toContain("자료 본문입니다");
    expect(글.시스템).toContain("한 글자도 바꾸지 말고 그대로");
    expect(글.시스템).toContain("출처를 지어내지 마세요");
  });
});
