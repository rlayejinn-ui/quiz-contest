import { describe, expect, it } from "vitest";
import { 내답안으로, 순위행으로, 원래번호로, 응시목록행으로, 응시화면으로, 화면문항 } from "./attempt-rows";

const 화면응답 = {
  attempt_id: "a1",
  started_at: "2026-12-11T01:00:00.123456+00:00",
  deadline: "2026-12-11T01:05:00.123456+00:00",
  server_now: "2026-12-11T01:01:00.123456+00:00",
  submitted_at: null,
  score: null,
  late: null,
  leave_count: 2,
  questions: [{ question_id: "q1", body: "본문", choices: [3, 1, 4, 2].map((no) => ({ no, text: `선택 ${no}` })) }],
};

describe("응시화면으로", () => {
  it("남은 시간은 서버가 준 마감과 서버 현재 시각의 차이다", () => {
    const 화면 = 응시화면으로(화면응답)!;
    expect(화면.남은밀리초).toBe(240_000);
    expect(화면.제출).toBeNull();
    expect(화면.이탈횟수).toBe(2);
    expect(화면.문항들[0].선택지.map((c) => c.번호)).toEqual([3, 1, 4, 2]);
  });

  it("마감이 지났으면 남은 시간은 음수가 아니라 0이다", () => {
    expect(응시화면으로({ ...화면응답, server_now: "2026-12-11T02:00:00+00:00" })!.남은밀리초).toBe(0);
  });

  it("제출한 응시는 점수와 지각 여부를 담는다", () => {
    const 화면 = 응시화면으로({ ...화면응답, submitted_at: "2026-12-11T01:06:00+00:00", score: 0, late: true, questions: [] })!;
    expect(화면.제출).toEqual({ 점수: 0, 지각: true });
    expect(화면.문항들).toEqual([]);
  });

  it("응시가 없으면(null) null, 모양이 틀려도 null", () => {
    expect(응시화면으로(null)).toBeNull();
    expect(응시화면으로({ ...화면응답, questions: [{ question_id: "q1" }] })).toBeNull();
  });
});

describe("내답안으로", () => {
  const 응답 = { score: 3, late: false, revealed: false, rows: [{ no: 1, body: null, choice_text: null, correct_text: null }] };

  it("공개 전의 행에는 본문과 정답이 없다", () => {
    expect(내답안으로(응답)).toEqual({ 점수: 3, 지각: false, 공개: false, 행들: [{ 번호: 1, 본문: null, 선택: null, 정답: null }] });
  });

  it("공개 전이라고 하면서 본문이나 정답이 오면 버린다", () => {
    const 샜다 = { ...응답, rows: [{ no: 1, body: "본문", choice_text: "가", correct_text: "나" }] };
    expect(내답안으로(샜다)!.행들[0]).toEqual({ 번호: 1, 본문: null, 선택: "가", 정답: null });
  });

  it("공개 뒤에는 본문과 정답을 담는다", () => {
    const 공개 = { ...응답, revealed: true, rows: [{ no: 1, body: "본문", choice_text: "가", correct_text: "나" }] };
    expect(내답안으로(공개)!.행들[0]).toEqual({ 번호: 1, 본문: "본문", 선택: "가", 정답: "나" });
  });

  it("제출 전(null)이면 null", () => {
    expect(내답안으로(null)).toBeNull();
  });
});

describe("순위행으로, 응시목록행으로", () => {
  it("순위표 행은 네 가지만 담는다", () => {
    expect(순위행으로({ rank: 1, display_name: "응시자1", score: 3, elapsed: 100, user_id: "x" })).toEqual({
      순위: 1,
      이름: "응시자1",
      점수: 3,
      걸린초: 100,
    });
  });

  it("응시 목록 행의 상태를 한글로 바꾼다", () => {
    const 행 = { display_name: "응시자1", started_at: "x", submitted_at: null, status: "in_progress", leave_count: 1 };
    expect(응시목록행으로(행)).toEqual({ 이름: "응시자1", 상태: "응시 중", 이탈횟수: 1 });
    expect(응시목록행으로({ ...행, status: "late" })!.상태).toBe("지각");
    expect(응시목록행으로({ ...행, status: "on_time" })!.상태).toBe("제출");
    expect(응시목록행으로({ ...행, status: "?" })).toBeNull();
  });
});

describe("선택지 위치와 원래 번호", () => {
  const 문항들 = 응시화면으로(화면응답)!.문항들; // 문항 q1, 화면 순서의 원래 번호는 3, 1, 4, 2

  it("브라우저에 보내는 번호는 화면 위치 1~4다", () => {
    const 화면 = 화면문항(문항들);
    expect(화면[0].선택지.map((c) => c.번호)).toEqual([1, 2, 3, 4]);
    expect(화면[0].선택지.map((c) => c.글)).toEqual(["선택 3", "선택 1", "선택 4", "선택 2"]);
  });

  it("낸 위치를 원래 번호로 되돌린다", () => {
    expect(원래번호로([{ question_id: "q1", choice: 1 }], 문항들)).toEqual([{ question_id: "q1", choice: 3 }]);
    expect(원래번호로([{ question_id: "q1", choice: 4 }], 문항들)).toEqual([{ question_id: "q1", choice: 2 }]);
  });

  it("범위 밖 값과 응시에 없는 문항은 null(원래 번호를 직접 넣는 길을 막는다)", () => {
    for (const choice of [0, 5, -1, 1.5]) expect(원래번호로([{ question_id: "q1", choice }], 문항들)).toBeNull();
    expect(원래번호로([{ question_id: "Q1", choice: 1 }], 문항들)).toBeNull();
    expect(원래번호로([{ question_id: "q9", choice: 1 }], 문항들)).toBeNull();
  });
});
