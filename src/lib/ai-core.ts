// AI 초안의 순수 부분: 모델 고르기, 프롬프트, 응답 해석(DESIGN 10.2~10.3절). 서버 전용 모듈(ai.ts)이 쓰고, 시험하려고 따로 뒀다.

export const 자료최대글자 = 8000;
export const 우선모델 = "nvidia/nemotron-3.5-super-vl:free";
// 목록 조회가 실패했을 때 쓰는 기본 후보(2026-12-09 오픈라우터 공개 목록에서 확인한 무료 텍스트 출력 모델)
export const 모델후보기본값 = [
  우선모델,
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
] as const;

export type 모델정보 = { 번호: string; 입력: string[]; 출력: string[] };

export type 초안 = {
  본문: string;
  선택지: string[];
  정답: number;
  판단기준: string;
  근거문장: string;
};

/**
 * 시도할 모델을 고른다. 이름 끝이 `:free`이고 출력이 글자뿐이며 입력에 글자가 있는 모델만 쓴다.
 * (이미지를 만들어 내는 모델과 유료 모델은 뺀다. 이미지를 읽을 수 있는 모델도 글자만 쓰므로 허용한다.)
 * 목록에 있으면 우선 모델을 먼저, 그다음 목록 순서대로 최대 `최대`개. 목록에 없는 모델은 시도하지 않는다(404 방지).
 */
export function 모델고르기(목록: readonly 모델정보[], 최대: number): string[] {
  const 쓸수있는 = 목록.filter(
    (모델) =>
      모델.번호.endsWith(":free") &&
      모델.출력.length === 1 &&
      모델.출력[0] === "text" &&
      모델.입력.includes("text"),
  );
  const 번호들 = 쓸수있는.map((모델) => 모델.번호);
  const 순서 = 번호들.includes(우선모델) ? [우선모델, ...번호들.filter((번호) => 번호 !== 우선모델)] : 번호들;
  return 순서.slice(0, 최대);
}

export function 프롬프트만들기(자료: string): { 시스템: string; 사용자: string } {
  const 시스템 = [
    "당신은 4지선다 퀴즈 문항을 만드는 출제 도우미입니다. 아래 규칙을 모두 지키세요.",
    "- 문항은 주어진 자료에 있는 내용으로만 만들고, 정답은 유일해야 합니다.",
    "- 선택지 4개는 서로 달라야 하고, 부정문과 「모두 맞음」, 「정답 없음」 같은 보기를 쓰지 않습니다.",
    "- 「가장」, 「최초」, 「최고」, 「제일」, 「최대」, 「최소」 같은 최상급 표현을 쓰면 판단 기준(무엇으로 쟀는지, 언제 기준인지)을 criterion에 적습니다. 쓰지 않으면 criterion은 빈 글자입니다.",
    "- evidence에는 자료에서 그 문항의 근거가 되는 문장을 한 글자도 바꾸지 말고 그대로 옮겨 적습니다. 요약하거나 고쳐 쓰지 마세요. 출처를 지어내지 마세요.",
    "- 응답은 JSON 하나만 쓰고 다른 글은 쓰지 않습니다. 형식: {\"questions\":[{\"body\":\"문항 본문\",\"choices\":[\"보기1\",\"보기2\",\"보기3\",\"보기4\"],\"correct\":1,\"criterion\":\"\",\"evidence\":\"자료의 문장\"}]}",
    "- correct는 정답 보기의 번호(1~4)입니다.",
  ].join("\n");
  const 사용자 = `아래 자료로 문항 5개를 만드세요.\n\n[자료 시작]\n${자료}\n[자료 끝]`;
  return { 시스템, 사용자 };
}

const 본문최대 = 500;
const 선택지최대 = 200;
const 기준최대 = 300;
const 근거최대 = 1000;
const 초안최대수 = 8;

function 글자인가(값: unknown): 값 is string {
  return typeof 값 === "string";
}

/** 모델이 돌려준 글에서 JSON을 꺼낸다. 코드 블록 표시나 앞뒤 설명이 붙어도 가장 바깥의 객체나 배열을 찾는다. */
export function JSON꺼내기(글: string): unknown | null {
  const 벗김 = 글.replace(/```(?:json)?/gi, "");
  // 글에서 더 앞에서 시작하는 쪽이 바깥 JSON이다(`[{...}]`의 안쪽 객체를 먼저 꺼내지 않도록 시작 위치 순서로 시도한다).
  const 후보들: { 시작: number; 글: string }[] = [];
  const 객체시작 = 벗김.indexOf("{");
  const 객체끝 = 벗김.lastIndexOf("}");
  if (객체시작 >= 0 && 객체끝 > 객체시작) 후보들.push({ 시작: 객체시작, 글: 벗김.slice(객체시작, 객체끝 + 1) });
  const 배열시작 = 벗김.indexOf("[");
  const 배열끝 = 벗김.lastIndexOf("]");
  if (배열시작 >= 0 && 배열끝 > 배열시작) 후보들.push({ 시작: 배열시작, 글: 벗김.slice(배열시작, 배열끝 + 1) });
  후보들.sort((가, 나) => 가.시작 - 나.시작);
  for (const 후보 of 후보들) {
    try {
      return JSON.parse(후보.글);
    } catch {
      // 다음 후보로 간다.
    }
  }
  return null;
}

/** 응답 글에서 형식이 맞는 초안만 골라낸다(필수 칸, 선택지 4개, 정답 1~4, 길이 상한). 형식이 틀린 문항은 버린다. */
export function 초안추출(글: string): 초안[] {
  const 해석 = JSON꺼내기(글);
  const 목록 = Array.isArray(해석)
    ? 해석
    : typeof 해석 === "object" && 해석 !== null && Array.isArray((해석 as { questions?: unknown }).questions)
      ? (해석 as { questions: unknown[] }).questions
      : [];
  const 결과: 초안[] = [];
  for (const 행 of 목록) {
    if (typeof 행 !== "object" || 행 === null) continue;
    const 값 = 행 as Record<string, unknown>;
    const 본문 = 글자인가(값.body) ? 값.body.trim() : "";
    const 선택지 = Array.isArray(값.choices) ? 값.choices : [];
    const 근거 = 글자인가(값.evidence) ? 값.evidence.trim() : "";
    const 기준 = 글자인가(값.criterion) ? 값.criterion.trim() : "";
    const 정답 = typeof 값.correct === "number" ? 값.correct : Number.NaN;
    if (본문 === "" || 본문.length > 본문최대) continue;
    if (선택지.length !== 4 || !선택지.every((보기) => 글자인가(보기) && 보기.trim() !== "" && 보기.trim().length <= 선택지최대)) continue;
    if (!Number.isInteger(정답) || 정답 < 1 || 정답 > 4) continue;
    if (근거 === "" || 근거.length > 근거최대 || 기준.length > 기준최대) continue;
    결과.push({
      본문,
      선택지: (선택지 as string[]).map((보기) => 보기.trim()),
      정답,
      판단기준: 기준,
      근거문장: 근거,
    });
    if (결과.length >= 초안최대수) break;
  }
  return 결과;
}
