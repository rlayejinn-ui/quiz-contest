// DB가 돌려준 행을 화면이 쓰는 모양으로 바꾼다. 서버 전용 모듈(contests.ts)이 쓰고, 시험하려고 따로 뒀다.
// DB 응답을 그대로 믿지 않고 모양을 확인한다. 모양이 틀린 행은 null로 돌려 건너뛴다.

export type 대회단계 = "upcoming" | "running" | "ended" | "revealed";

export type 대회요약 = {
  번호: string;
  제목: string;
  시작: Date;
  종료: Date;
  출제자이름: string;
  승인문항수: number;
  단계: 대회단계;
};

export type 문항 = {
  번호: string;
  본문: string;
  선택지: string[];
  정답: number;
  승인: boolean;
  판단기준: string;
  근거문장: string;
  근거출처: string;
};

const 단계들: readonly string[] = ["upcoming", "running", "ended", "revealed"];

function 객체인가(값: unknown): 값 is Record<string, unknown> {
  return typeof 값 === "object" && 값 !== null;
}

function 시각으로(값: unknown): Date | null {
  if (typeof 값 !== "string") return null;
  const 시각 = new Date(값);
  return Number.isNaN(시각.getTime()) ? null : 시각;
}

/** `qz_contests_public`의 한 행. 이메일과 사용자 번호는 애초에 오지 않는다. */
export function 대회요약으로(행: unknown): 대회요약 | null {
  if (!객체인가(행)) return null;
  const 시작 = 시각으로(행.starts_at);
  const 종료 = 시각으로(행.ends_at);
  if (
    typeof 행.id !== "string" ||
    typeof 행.title !== "string" ||
    typeof 행.setter_name !== "string" ||
    typeof 행.approved_count !== "number" ||
    typeof 행.stage !== "string" ||
    !단계들.includes(행.stage) ||
    !시작 ||
    !종료
  ) {
    return null;
  }
  return {
    번호: 행.id,
    제목: 행.title,
    시작,
    종료,
    출제자이름: 행.setter_name,
    승인문항수: 행.approved_count,
    단계: 행.stage as 대회단계,
  };
}

/** `qz_questions`의 한 행(출제자 화면용). 비어 있는 판단 기준, 근거, 출처는 빈 글자로 바꾼다. */
export function 문항으로(행: unknown): 문항 | null {
  if (!객체인가(행)) return null;
  if (
    typeof 행.id !== "string" ||
    typeof 행.body !== "string" ||
    !Array.isArray(행.choices) ||
    행.choices.length !== 4 ||
    !행.choices.every((글: unknown) => typeof 글 === "string") ||
    typeof 행.correct_choice !== "number" ||
    typeof 행.approved !== "boolean"
  ) {
    return null;
  }
  const 글로 = (값: unknown) => (typeof 값 === "string" ? 값 : "");
  return {
    번호: 행.id,
    본문: 행.body,
    선택지: 행.choices as string[],
    정답: 행.correct_choice,
    승인: 행.approved,
    판단기준: 글로(행.criterion),
    근거문장: 글로(행.evidence),
    근거출처: 글로(행.evidence_source),
  };
}

export const 단계안내: Record<대회단계, string> = {
  upcoming: "시작 전",
  running: "진행 중",
  ended: "종료",
  revealed: "정답 공개",
};
