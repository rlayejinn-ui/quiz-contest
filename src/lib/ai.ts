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

type 한번결과 = { 종류: "성공"; 초안들: 초안[] } | { 종류: "제한" } | { 종류: "실패"; 이유: string };

async function 한번시도(
  가져오기: typeof fetch,
  키: string,
  모델: string,
  글: { 시스템: string; 사용자: string },
  제한: number,
): Promise<한번결과> {
  try {
    const { 응답, 본문 } = await 시간제한으로가져오기<{ 응답: Response; 본문: unknown }>(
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
      async (받은응답) => ({ 응답: 받은응답, 본문: 받은응답.ok ? await 받은응답.json() : null }),
    );
    if (응답.status === 429) return { 종류: "제한" };
    if (!응답.ok) return { 종류: "실패", 이유: `응답 ${응답.status}` };
    const 내용 = (본문 as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
    if (typeof 내용 !== "string") return { 종류: "실패", 이유: "응답 형식" };
    const 초안들 = 초안추출(내용);
    if (초안들.length === 0) return { 종류: "실패", 이유: "초안 형식" };
    return { 종류: "성공", 초안들 };
  } catch (오류) {
    return { 종류: "실패", 이유: 오류 instanceof Error && 오류.name === "AbortError" ? "시간 초과" : "연결" };
  }
}

/**
 * 자료로 문항 초안을 만든다. 모델을 최대 4개까지 차례로 시도하고, 429는 같은 모델에 한 번만 다시 시도한다.
 * 키가 없거나 모두 실패하면 이유를 돌려준다(호출한 쪽이 「실패」 안내를 만든다).
 */
export async function 초안만들기(자료: string, 옵션값: 옵션 = {}): Promise<초안결과> {
  const 키 = 옵션값.키 ?? process.env.OPENROUTER_API_KEY;
  if (!키) return { 성공: false, 이유: "AI를 쓸 수 없습니다" };
  const 가져오기 = 옵션값.가져오기 ?? fetch;
  const 기다리기 = 옵션값.기다리기 ?? ((밀리초: number) => new Promise<void>((끝) => setTimeout(끝, 밀리초)));
  const 지금 = 옵션값.지금 ?? Date.now;
  const 시작 = 지금();
  const 남은시간 = () => 전체예산밀리초 - (지금() - 시작);

  const 잘림 = 자료.length > 자료최대글자;
  const 글 = 프롬프트만들기(잘림 ? 자료.slice(0, 자료최대글자) : 자료);
  const 모델들 = 모델고르기(await 모델목록읽기(가져오기, 지금), 최대시도모델수);
  if (모델들.length === 0) return { 성공: false, 이유: "쓸 수 있는 무료 모델이 없습니다" };

  let 마지막이유 = "AI가 응답하지 않았습니다";
  for (const 모델 of 모델들) {
    for (let 회차 = 0; 회차 < 2; 회차 += 1) {
      if (남은시간() < 1_000) return { 성공: false, 이유: "AI 응답 시간이 지났습니다" };
      const 결과 = await 한번시도(가져오기, 키, 모델, 글, Math.min(시도상한밀리초, 남은시간()));
      if (결과.종류 === "성공") return { 성공: true, 초안들: 결과.초안들, 잘림 };
      if (결과.종류 === "제한" && 회차 === 0) {
        // 429: 짧게 기다린 뒤 같은 모델에 한 번만 다시 시도한다.
        await 기다리기(Math.min(이전기다림밀리초, Math.max(0, 남은시간() - 1_000)));
        continue;
      }
      마지막이유 = 결과.종류 === "제한" ? "AI 요청이 많아 잠시 쓸 수 없습니다" : "AI 응답을 쓸 수 없었습니다";
      console.error("AI 시도 실패", { 모델, 이유: 결과.종류 === "제한" ? "429" : 결과.이유 });
      break;
    }
  }
  return { 성공: false, 이유: 마지막이유 };
}
