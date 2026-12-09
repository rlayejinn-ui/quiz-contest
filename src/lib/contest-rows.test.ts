import { describe, expect, it } from "vitest";
import { 대회요약으로, 문항으로 } from "./contest-rows";

const 좋은행 = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  title: "[시험] 대회",
  starts_at: "2026-12-15T00:00:00+00:00",
  ends_at: "2026-12-15T00:30:00+00:00",
  setter_name: "출제자1",
  approved_count: 5,
  stage: "upcoming",
};

describe("대회요약으로", () => {
  it("정상 행을 바꾼다", () => {
    const 요약 = 대회요약으로(좋은행);
    expect(요약?.제목).toBe("[시험] 대회");
    expect(요약?.시작.toISOString()).toBe("2026-12-15T00:00:00.000Z");
    expect(요약?.단계).toBe("upcoming");
    expect(요약?.승인문항수).toBe(5);
  });
  it("모양이 틀린 행은 null", () => {
    expect(대회요약으로(null)).toBeNull();
    expect(대회요약으로("x")).toBeNull();
    expect(대회요약으로({ ...좋은행, stage: "soon" })).toBeNull();
    expect(대회요약으로({ ...좋은행, starts_at: "아무 때나" })).toBeNull();
    expect(대회요약으로({ ...좋은행, approved_count: "5" })).toBeNull();
    expect(대회요약으로({ ...좋은행, title: undefined })).toBeNull();
  });
  it("행에 다른 열이 섞여 와도 결과에는 싣지 않는다", () => {
    const 요약 = 대회요약으로({ ...좋은행, setter_id: "비밀", email: "a@b.c", source_text: "자료" });
    expect(Object.keys(요약 ?? {}).sort()).toEqual(
      ["번호", "제목", "시작", "종료", "출제자이름", "승인문항수", "단계"].sort(),
    );
  });
});

describe("문항으로", () => {
  const 문항행 = {
    id: "123e4567-e89b-12d3-a456-426614174001",
    body: "본문",
    choices: ["가", "나", "다", "라"],
    correct_choice: 2,
    approved: false,
    criterion: null,
    evidence: "근거",
    evidence_source: null,
  };
  it("null인 열은 빈 글자로 바꾼다", () => {
    const 결과 = 문항으로(문항행);
    expect(결과?.판단기준).toBe("");
    expect(결과?.근거문장).toBe("근거");
    expect(결과?.근거출처).toBe("");
    expect(결과?.정답).toBe(2);
  });
  it("선택지가 4개가 아니거나 글자가 아니면 null", () => {
    expect(문항으로({ ...문항행, choices: ["가", "나", "다"] })).toBeNull();
    expect(문항으로({ ...문항행, choices: ["가", "나", "다", 4] })).toBeNull();
    expect(문항으로({ ...문항행, approved: "false" })).toBeNull();
  });
});
