// AI 문항 초안(DESIGN 10장, PRD FR-17~21). 오픈라우터의 무료 모델을 차례로 시도한다.
// 키는 서버 환경 변수 OPENROUTER_API_KEY로만 읽는다(NEXT_PUBLIC_ 접두어 없음). 키 값, 요청 머리글, 모델 응답 전체는 로그에 남기지 않는다.
import "server-only";
import {
  모델고르기,
  초안추출,
  프롬프트만들기,
  모델후보기본값,
  자료최대글자,
  type 모델정보,
  type 초안,
} from "@/lib/ai-core";

export type { 초안 } from "@/lib/ai-core";
export type 초안결과 = { 성공: true; 초안들: 초안[]; 잘림: boolean } | { 성공: false; 이유: string };

const 주소 = "https://openrouter.ai/api/v1";
// 서버 액션이 있는 페이지의 maxDuration(60초) 안에서 끝나도록 전체 예산을 정한다(DESIGN 10.2절, 15장 8번).
const 전체예산밀리초 = 50_000;
// 실제 무료 모델의 응답이 14~30초 걸렸다(2026-12-11). 20초면 정상 응답을 버리게 된다.
const 시도상한밀리초 = 35_000;
const 목록상한밀리초 = 8_000;
const 목록보관밀리초 = 10 * 60_000;
const 최대시도모델수 = 4;
const 이전기다림밀리초 = 1_500;

type 옵션 = {
  키?: string;
  가져오기?: typeof fetch;
  기다리기?: (밀리초: number) => Promise<void>;
  지금?: () => number;
};

let 보관한목록: { 가져온때: number; 모델들: 모델정보[] } | null = null;

/** 시험에서 모듈 안에 보관한 모델 목록을 비운다. */
export function 모델목록보관비우기() {
  보관한목록 = null;
}

// 응답 머리글이 먼저 오고 본문은 한참 뒤에 올 수 있으므로, 본문을 다 읽을 때까지(읽기) 같은 타이머를 건다.
async function 시간제한으로가져오기<결과>(
  가져오기: typeof fetch,
  주소값: string,
  초기값: RequestInit,
  제한: number,
  읽기: (응답: Response) => Promise<결과>,
): Promise<결과> {
  const 중단 = new AbortController();
  const 타이머 = setTimeout(() => 중단.abort(), 제한);
  try {
    return await 읽기(await 가져오기(주소값, { ...초기값, signal: 중단.signal, cache: "no-store" }));
  } finally {
    clearTimeout(타이머);
  }
}

// 모델 목록은 몇 분 보관한다. 조회가 실패하면 마지막으로 성공한 목록, 그것도 없으면 코드 안의 기본 후보를 쓴다.
async function 모델목록읽기(가져오기: typeof fetch, 지금: () => number): Promise<모델정보[]> {
  if (보관한목록 && 지금() - 보관한목록.가져온때 < 목록보관밀리초) return 보관한목록.모델들;
  try {
    const 본문 = await 시간제한으로가져오기<unknown>(가져오기, `${주소}/models`, {}, 목록상한밀리초, async (응답) => {
      if (!응답.ok) throw new Error(`모델 목록 응답 ${응답.status}`);
      return 응답.json();
    });
    const 자료 = typeof 본문 === "object" && 본문 !== null ? (본문 as { data?: unknown }).data : null;
    if (!Array.isArray(자료)) throw new Error("모델 목록 모양이 다름");
    const 모델들 = 자료.flatMap((행): 모델정보[] => {
      const 모양 = 행 as { id?: unknown; architecture?: { input_modalities?: unknown; output_modalities?: unknown } };
      if (typeof 모양.id !== "string") return [];
      const 입력 = Array.isArray(모양.architecture?.input_modalities) ? (모양.architecture.input_modalities as unknown[]) : [];
      const 출력 = Array.isArray(모양.architecture?.output_modalities) ? (모양.architecture.output_modalities as unknown[]) : [];
      return [{ 번호: 모양.id, 입력: 입력.filter((x): x is string => typeof x === "string"), 출력: 출력.filter((x): x is string => typeof x === "string") }];
    });
    보관한목록 = { 가져온때: 지금(), 모델들 };
    return 모델들;
  } catch (오류) {
    console.error("모델 목록 조회 실패", { 이유: 오류 instanceof Error ? 오류.name : "알 수 없음" });
    if (보관한목록) return 보관한목록.모델들;
    return 모델후보기본값.map((번호) => ({ 번호, 입력: ["text"], 출력: ["text"] }));
  }
}

// 실패 원인. 화면 문구와 서버 로그가 같은 말을 쓴다. 키 값, 요청 머리글, 응답 본문, 오류 메시지는 담지 않는다
// (fetch의 오류 메시지에는 머리글 값, 곧 키가 들어갈 수 있다).
type 실패원인 = {
  글: string; // 「응답 401」, 「시간 초과」, 「연결 오류」, 「응답 형식 오류」
  상태?: number;
  자세히?: string; // 로그에만 쓴다
};

type 한번결과 = { 종류: "성공"; 초안들: 초안[] } | { 종류: "실패"; 원인: 실패원인 };

const 응답코드 = (상태: number, 자세히?: string): 한번결과 => ({
  종류: "실패",
  원인: { 글: `응답 ${상태}`, 상태, 자세히 },
});
const 형식오류 = (자세히: string): 한번결과 => ({ 종류: "실패", 원인: { 글: "응답 형식 오류", 자세히 } });

type 응답본문 = {
  error?: { code?: unknown };
  choices?: { finish_reason?: unknown; message?: { content?: unknown } }[];
};

async function 한번시도(
  가져오기: typeof fetch,
  키: string,
  모델: string,
  글: { 시스템: string; 사용자: string },
  제한: number,
): Promise<한번결과> {
  try {
    const { 응답, 본문 } = await 시간제한으로가져오기<{ 응답: Response; 본문: 응답본문 | null }>(
      가져오기,
      `${주소}/chat/completions`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${키}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: 모델,
          messages: [
            { role: "system", content: 글.시스템 },
            { role: "user", content: 글.사용자 },
          ],
          temperature: 0.3,
          max_tokens: 4000,
        }),
      },
      제한,
      async (받은응답) => ({ 응답: 받은응답, 본문: 받은응답.ok ? ((await 받은응답.json()) as 응답본문) : null }),
    );
    if (!응답.ok) return 응답코드(응답.status);
    // 처리를 시작한 뒤의 오류는 상태 200의 본문 안 error로 오기도 한다.
    if (본문?.error) {
      const 코드 = Number(본문.error.code);
      return Number.isInteger(코드) ? 응답코드(코드, "200 본문 안") : 형식오류("200 본문 안의 error에 코드 없음");
    }
    const 선택 = 본문?.choices?.[0];
    const 끝이유 = typeof 선택?.finish_reason === "string" && /^[a-z_]{1,30}$/.test(선택.finish_reason) ? 선택.finish_reason : "없음";
    const 내용 = 선택?.message?.content;
    if (typeof 내용 !== "string" || 내용 === "") return 형식오류(`finish_reason=${끝이유}`);
    const 초안들 = 초안추출(내용);
    if (초안들.length === 0) return 형식오류(`초안을 꺼내지 못함, finish_reason=${끝이유}`);
    return { 종류: "성공", 초안들 };
  } catch (오류) {
    const 이름 = 오류 instanceof Error ? 오류.name : "";
    if (이름 === "AbortError") return { 종류: "실패", 원인: { 글: "시간 초과" } };
    if (이름 === "SyntaxError") return 형식오류("JSON이 아님");
    // 오류 메시지는 남기지 않고, 이름과 짧은 원인 코드(ENOTFOUND, ECONNRESET 등)만 남긴다.
    const 코드 = (오류 as { cause?: { code?: unknown } } | null)?.cause?.code;
    const 원인코드 = typeof 코드 === "string" && /^[A-Z0-9_]{2,40}$/.test(코드) ? ` ${코드}` : "";
    return { 종류: "실패", 원인: { 글: "연결 오류", 자세히: `${이름 || "알 수 없음"}${원인코드}` } };
  }
}

/** 실패를 한 줄로 서버 로그에 남기고 화면에 보일 이유를 돌려준다. */
function 실패로끝내기(머리: string, 시도들: { 모델: string; 원인: 실패원인; 걸린초: number }[], 키: string, 원인붙임 = true): 초안결과 {
  const 원인들 = [...new Set(시도들.map((시도) => 시도.원인.글))].join(", ");
  const 이유 = 원인붙임 && 원인들 ? `${머리}(원인: ${원인들})` : 머리;
  // 키 값은 남기지 않고, 붙여 넣기 실수를 알 수 있게 모양만 본다.
  const 모양이상 = /["']/.test(키) || !키.startsWith("sk-or-") ? "예" : "아니오";
  const 기록 = 시도들
    .map((시도) => `${시도.모델}=${시도.원인.글}${시도.원인.자세히 ? `[${시도.원인.자세히}]` : ""}(${시도.걸린초}초)`)
    .join("; ");
  console.error(`AI 초안 실패: ${이유} | 키 모양 이상: ${모양이상} | 시도: ${기록 || "없음"}`);
  return { 성공: false, 이유 };
}

/**
 * 자료로 문항 초안을 만든다. 모델을 최대 4개까지 차례로 시도하고, 429는 같은 모델에 한 번만 다시 시도한다.
 * 키가 없거나 모두 실패하면 이유를 돌려준다(호출한 쪽이 「실패」 안내를 만든다).
 */
export async function 초안만들기(자료: string, 옵션값: 옵션 = {}): Promise<초안결과> {
  // 붙여 넣을 때 앞뒤에 붙은 공백, 줄바꿈, BOM은 떼고 쓴다.
  const 키 = (옵션값.키 ?? process.env.OPENROUTER_API_KEY)?.trim();
  if (!키) {
    console.error("AI 초안 실패: OPENROUTER_API_KEY 없음");
    return { 성공: false, 이유: "AI를 쓸 수 없습니다(키가 설정되지 않음)" };
  }
  // 영문, 숫자, 기호가 아닌 글자(한글, 말줄임표, 중간의 줄바꿈과 공백)가 있으면 fetch가 요청을 보내지 못한다.
  if (/[^\x21-\x7e]/.test(키)) {
    console.error("AI 초안 실패: OPENROUTER_API_KEY에 쓸 수 없는 글자가 있음(공백, 줄바꿈, 영문이 아닌 글자)");
    return { 성공: false, 이유: "AI 키에 쓸 수 없는 글자가 있습니다(OPENROUTER_API_KEY를 다시 넣으세요)" };
  }
  const 가져오기 = 옵션값.가져오기 ?? fetch;
  const 기다리기 = 옵션값.기다리기 ?? ((밀리초: number) => new Promise<void>((끝) => setTimeout(끝, 밀리초)));
  const 지금 = 옵션값.지금 ?? Date.now;
  const 시작 = 지금();
  const 남은시간 = () => 전체예산밀리초 - (지금() - 시작);

  const 잘림 = 자료.length > 자료최대글자;
  const 글 = 프롬프트만들기(잘림 ? 자료.slice(0, 자료최대글자) : 자료);
  const 모델들 = 모델고르기(await 모델목록읽기(가져오기, 지금), 최대시도모델수);
  const 시도들: { 모델: string; 원인: 실패원인; 걸린초: number }[] = [];
  if (모델들.length === 0) return 실패로끝내기("쓸 수 있는 무료 모델이 없습니다", 시도들, 키);

  for (const 모델 of 모델들) {
    for (let 회차 = 0; 회차 < 2; 회차 += 1) {
      if (남은시간() < 1_000) return 실패로끝내기("AI 응답 시간이 지났습니다", 시도들, 키);
      const 시도시작 = 지금();
      const 결과 = await 한번시도(가져오기, 키, 모델, 글, Math.min(시도상한밀리초, 남은시간()));
      if (결과.종류 === "성공") return { 성공: true, 초안들: 결과.초안들, 잘림 };
      시도들.push({ 모델, 원인: 결과.원인, 걸린초: Math.round((지금() - 시도시작) / 100) / 10 });
      // 키가 틀리면 어느 모델이든 같으므로 더 시도하지 않는다.
      if (결과.원인.상태 === 401) return 실패로끝내기("AI 키가 거부되었습니다(OpenRouter 응답 401)", 시도들, 키, false);
      if (결과.원인.상태 === 429 && 회차 === 0) {
        // 429: 짧게 기다린 뒤 같은 모델에 한 번만 다시 시도한다.
        await 기다리기(Math.min(이전기다림밀리초, Math.max(0, 남은시간() - 1_000)));
        continue;
      }
      break;
    }
  }
  return 실패로끝내기("AI 응답을 쓸 수 없었습니다", 시도들, 키);
}
