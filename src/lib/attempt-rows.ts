// 응시 DB 함수의 결과를 화면이 쓰는 모양으로 바꾼다(DESIGN 5.4절). 서버 전용 모듈(attempts.ts)이 쓰고, 시험하려고 따로 뒀다.
// DB 응답을 그대로 믿지 않고 모양을 확인한다. 정해진 값만 옮기므로 다른 열이 섞여 와도 화면으로 넘어가지 않는다.

import type { 답 } from "./attempt-screen";

export type 응시문항 = { 번호: string; 본문: string; 선택지: { 번호: number; 글: string }[] };

export type 응시화면정보 = {
  응시번호: string;
  남은밀리초: number;
  제출: { 점수: number; 지각: boolean } | null;
  이탈횟수: number;
  문항들: 응시문항[];
};

export type 내답안행 = { 번호: number; 본문: string | null; 선택: string | null; 정답: string | null };
export type 내답안정보 = { 점수: number; 지각: boolean; 공개: boolean; 행들: 내답안행[] };
export type 순위행 = { 순위: number; 이름: string; 점수: number; 걸린초: number };
export type 응시상태 = "응시 중" | "제출" | "지각";
export type 응시목록행 = { 이름: string; 상태: 응시상태; 이탈횟수: number };

function 객체인가(값: unknown): 값 is Record<string, unknown> {
  return typeof 값 === "object" && 값 !== null && !Array.isArray(값);
}

const 시각값 = (값: unknown) => (typeof 값 === "string" ? Date.parse(값) : Number.NaN);
const 글또는없음 = (값: unknown) => (typeof 값 === "string" ? 값 : null);

function 문항으로(값: unknown): 응시문항 | null {
  if (!객체인가(값) || typeof 값.question_id !== "string" || typeof 값.body !== "string" || !Array.isArray(값.choices)) {
    return null;
  }
  const 선택지 = 값.choices.flatMap((하나: unknown) =>
    객체인가(하나) && typeof 하나.no === "number" && typeof 하나.text === "string" ? [{ 번호: 하나.no, 글: 하나.text }] : [],
  );
  if (선택지.length !== 4) return null;
  return { 번호: 값.question_id, 본문: 값.body, 선택지 };
}

/** 브라우저에 보낼 문항. 선택지 번호를 화면 위치(1~4)로 바꿔 섞기 전 번호를 보내지 않는다(DESIGN 9.3절). */
export function 화면문항(문항들: 응시문항[]): 응시문항[] {
  return 문항들.map((문항) => ({ ...문항, 선택지: 문항.선택지.map((선택지, 칸) => ({ 번호: 칸 + 1, 글: 선택지.글 })) }));
}

/** 낸 화면 위치를 원래 번호로 되돌린다. 응시에 없는 문항이나 1~4가 아닌 값이 있으면 null. */
export function 원래번호로(답들: 답[], 문항들: 응시문항[]): 답[] | null {
  const 되돌린것 = 답들.map((답) => {
    const 선택지 = 문항들.find((문항) => 문항.번호 === 답.question_id)?.선택지[답.choice - 1];
    return 선택지 ? { question_id: 답.question_id, choice: 선택지.번호 } : null;
  });
  return 되돌린것.some((답) => 답 === null) ? null : (되돌린것 as 답[]);
}

/** `qz_attempt_view`의 결과. 응시가 없으면 null. 남은 시간은 서버가 준 두 시각의 차이라 브라우저 시계와 무관하다. */
export function 응시화면으로(값: unknown): 응시화면정보 | null {
  if (!객체인가(값) || typeof 값.attempt_id !== "string" || !Array.isArray(값.questions)) return null;
  const 마감 = 시각값(값.deadline);
  const 지금 = 시각값(값.server_now);
  if (Number.isNaN(마감) || Number.isNaN(지금) || typeof 값.leave_count !== "number") return null;

  const 문항들 = 값.questions.map(문항으로);
  if (문항들.some((문항) => 문항 === null)) return null;

  let 제출: 응시화면정보["제출"] = null;
  if (값.submitted_at !== null) {
    if (typeof 값.score !== "number" || typeof 값.late !== "boolean") return null;
    제출 = { 점수: 값.score, 지각: 값.late };
  }

  return {
    응시번호: 값.attempt_id,
    남은밀리초: Math.max(0, 마감 - 지금),
    제출,
    이탈횟수: 값.leave_count,
    문항들: 문항들 as 응시문항[],
  };
}

/** `qz_my_answers`의 결과. 제출 전이면 null. 공개 전에는 본문과 정답을 담지 않는다. */
export function 내답안으로(값: unknown): 내답안정보 | null {
  if (!객체인가(값) || typeof 값.score !== "number" || typeof 값.late !== "boolean" || !Array.isArray(값.rows)) {
    return null;
  }
  const 공개 = 값.revealed === true;
  const 행들 = 값.rows.flatMap((행: unknown) =>
    객체인가(행) && typeof 행.no === "number"
      ? [
          {
            번호: 행.no,
            본문: 공개 ? 글또는없음(행.body) : null,
            선택: 글또는없음(행.choice_text),
            정답: 공개 ? 글또는없음(행.correct_text) : null,
          },
        ]
      : [],
  );
  return { 점수: 값.score, 지각: 값.late, 공개, 행들 };
}

/** `qz_leaderboard`의 한 행. 순위, 이름, 점수, 걸린 시간뿐이다. */
export function 순위행으로(행: unknown): 순위행 | null {
  if (
    !객체인가(행) ||
    typeof 행.rank !== "number" ||
    typeof 행.display_name !== "string" ||
    typeof 행.score !== "number" ||
    typeof 행.elapsed !== "number"
  ) {
    return null;
  }
  return { 순위: 행.rank, 이름: 행.display_name, 점수: 행.score, 걸린초: 행.elapsed };
}

const 상태이름: Record<string, 응시상태> = { in_progress: "응시 중", on_time: "제출", late: "지각" };

/** `qz_setter_attempts`의 한 행. */
export function 응시목록행으로(행: unknown): 응시목록행 | null {
  if (
    !객체인가(행) ||
    typeof 행.display_name !== "string" ||
    typeof 행.status !== "string" ||
    typeof 행.leave_count !== "number" ||
    !Object.hasOwn(상태이름, 행.status)
  ) {
    return null;
  }
  return { 이름: 행.display_name, 상태: 상태이름[행.status], 이탈횟수: 행.leave_count };
}
