import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { 모델목록보관비우기, 초안만들기 } from "./ai";

// 가짜 오픈라우터: 모델 목록과 채팅 응답을 순서대로 정해 준다. 실제 네트워크와 실제 키는 쓰지 않는다.
const 가짜키 = "test-key-abc123";
const 좋은응답 = {
  choices: [
    {
      message: {
        content: JSON.stringify({
          questions: [
            { body: "수도는?", choices: ["서울", "부산", "대구", "광주"], correct: 1, criterion: "", evidence: "서울은 수도이다." },
          ],
        }),
      },
    },
  ],
};
const 모델목록 = {
  data: ["m/one:free", "m/two:free", "m/three:free", "m/four:free", "m/five:free", "m/paid"].map((id) => ({
    id,
    architecture: { input_modalities: ["text"], output_modalities: ["text"] },
  })),
};

type 채팅계획 = { 상태: number; 본문?: unknown } | "연결오류" | "시간초과";

function 가짜만들기(계획: 채팅계획[], 목록: { 상태: number; 본문?: unknown } | "오류" = { 상태: 200, 본문: 모델목록 }) {
  const 채팅모델들: string[] = [];
  const 보낸글: string[] = [];
  let 다음 = 0;
  const 가져오기 = vi.fn(async (주소: string | URL | Request, 초기값?: RequestInit) => {
    const 값 = String(주소);
    if (값.endsWith("/models")) {
      if (목록 === "오류") throw new TypeError("연결");
      return new Response(JSON.stringify(목록.본문 ?? {}), { status: 목록.상태 });
    }
    const 몸 = JSON.parse(String(초기값?.body));
    채팅모델들.push(몸.model);
    보낸글.push(몸.messages[1].content);
    const 이번 = 계획[Math.min(다음, 계획.length - 1)];
    다음 += 1;
    if (이번 === "연결오류") throw new TypeError("연결");
    if (이번 === "시간초과") {
      const 오류 = new Error("중단");
      오류.name = "AbortError";
      throw 오류;
    }
    return new Response(JSON.stringify(이번.본문 ?? {}), { status: 이번.상태 });
  });
  return { 가져오기: 가져오기 as unknown as typeof fetch, 채팅모델들, 보낸글, 호출수: () => 가져오기.mock.calls.length };
}

const 기다림없이 = async () => {};

beforeEach(() => {
  모델목록보관비우기();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("초안만들기", () => {
  it("키가 없으면 호출하지 않고 실패한다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 200, 본문: 좋은응답 }]);
    const 결과 = await 초안만들기("자료", { 키: "", 가져오기: 가짜.가져오기 });
    expect(결과).toEqual({ 성공: false, 이유: "AI를 쓸 수 없습니다(키가 설정되지 않음)" });
    expect(가짜.호출수()).toBe(0);
  });

  it("첫 모델이 성공하면 초안을 돌려준다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 200, 본문: 좋은응답 }]);
    const 결과 = await 초안만들기("서울은 수도이다.", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    expect(결과.성공).toBe(true);
    if (결과.성공) {
      expect(결과.초안들).toHaveLength(1);
      expect(결과.잘림).toBe(false);
    }
    expect(가짜.채팅모델들).toEqual(["m/one:free"]);
  });

  it("429는 같은 모델에 한 번만 다시 시도하고, 두 번째 시도가 성공하면 끝난다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 429 }, { 상태: 200, 본문: 좋은응답 }]);
    const 기다림 = vi.fn(async () => {});
    const 결과 = await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림 });
    expect(결과.성공).toBe(true);
    expect(가짜.채팅모델들).toEqual(["m/one:free", "m/one:free"]);
    expect(기다림).toHaveBeenCalledTimes(1);
  });

  it("429가 두 번 나오면 다음 모델로 간다(같은 모델에 세 번째 시도는 없다)", async () => {
    const 가짜 = 가짜만들기([{ 상태: 429 }, { 상태: 429 }, { 상태: 200, 본문: 좋은응답 }]);
    const 결과 = await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    expect(결과.성공).toBe(true);
    expect(가짜.채팅모델들).toEqual(["m/one:free", "m/one:free", "m/two:free"]);
  });

  it("404, 5xx, 연결 오류, 시간 초과, 형식 오류는 곧바로 다음 모델로 간다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 404 }, { 상태: 503 }, "연결오류", "시간초과", { 상태: 200, 본문: 좋은응답 }]);
    const 결과 = await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    // 모델은 최대 4개까지만 시도하므로 네 번째에서 끝나고 실패한다.
    expect(결과.성공).toBe(false);
    expect(가짜.채팅모델들).toEqual(["m/one:free", "m/two:free", "m/three:free", "m/four:free"]);
  });

  it("응답 형식이 틀리면 다음 모델로 간다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 200, 본문: { choices: [{ message: { content: "죄송합니다" } }] } }, { 상태: 200, 본문: 좋은응답 }]);
    const 결과 = await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    expect(결과.성공).toBe(true);
    expect(가짜.채팅모델들).toEqual(["m/one:free", "m/two:free"]);
  });

  it("4개를 모두 쓰고도 실패하면 이유와 함께 실패한다. 유료와 5번째 모델은 시도하지 않는다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 500 }]);
    const 결과 = await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    expect(결과.성공).toBe(false);
    expect(가짜.채팅모델들).toHaveLength(4);
    expect(가짜.채팅모델들).not.toContain("m/paid");
    expect(가짜.채팅모델들).not.toContain("m/five:free");
  });

  it("모델 목록 조회가 실패하면 코드 안의 기본 후보로 시도한다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 200, 본문: 좋은응답 }], "오류");
    const 결과 = await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    expect(결과.성공).toBe(true);
    expect(가짜.채팅모델들[0]).toBe("nvidia/nemotron-3.5-super-vl:free");
  });

  it("자료가 8000자를 넘으면 앞 8000자만 보내고 잘렸다고 알린다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 200, 본문: 좋은응답 }]);
    const 긴자료 = "가".repeat(8000) + "나".repeat(500);
    const 결과 = await 초안만들기(긴자료, { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    expect(결과.성공 && 결과.잘림).toBe(true);
    expect(가짜.보낸글[0]).toContain("가".repeat(8000));
    expect(가짜.보낸글[0]).not.toContain("나");
  });

  it("전체 시간 예산이 지나면 더 시도하지 않고 실패한다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 500 }]);
    let 시계 = 0;
    const 지금 = () => {
      시계 += 30_000;
      return 시계;
    };
    const 결과 = await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이, 지금 });
    expect(결과.성공).toBe(false);
    expect(가짜.채팅모델들.length).toBeLessThan(4);
  });

  it("키 값은 로그에 남지 않는다", async () => {
    const 기록 = vi.spyOn(console, "error").mockImplementation(() => {});
    const 가짜 = 가짜만들기([{ 상태: 500 }]);
    await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    expect(기록).toHaveBeenCalled();
    expect(JSON.stringify(기록.mock.calls)).not.toContain(가짜키);
  });

  it("키는 요청 머리글에만 쓰이고 요청 본문에는 없다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 200, 본문: 좋은응답 }]);
    await 초안만들기("자료", { 키: 가짜키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    for (const 호출 of (가짜.가져오기 as unknown as { mock: { calls: [string, RequestInit?][] } }).mock.calls) {
      expect(String(호출[1]?.body ?? "")).not.toContain(가짜키);
    }
  });

  it("응답 머리글만 먼저 오고 본문이 늦는 시도도 시간 상한에서 끊고 다음 모델로 간다", async () => {
    vi.useFakeTimers();
    try {
      const 채팅모델들: string[] = [];
      // 실제 fetch처럼, 중단 신호가 오면 본문 읽기도 실패하게 만든다. 본문은 45초 뒤에야 끝난다.
      const 가져오기 = (async (주소: string | URL | Request, 초기값?: RequestInit) => {
        if (String(주소).endsWith("/models")) return new Response(JSON.stringify(모델목록));
        채팅모델들.push(JSON.parse(String(초기값?.body)).model);
        if (채팅모델들.length > 1) return new Response(JSON.stringify(좋은응답));
        const 본문 = new ReadableStream({
          start(제어) {
            const 늦게 = setTimeout(() => {
              제어.enqueue(new TextEncoder().encode(JSON.stringify(좋은응답)));
              제어.close();
            }, 45_000);
            초기값?.signal?.addEventListener("abort", () => {
              clearTimeout(늦게);
              제어.error(Object.assign(new Error("중단"), { name: "AbortError" }));
            });
          },
        });
        return new Response(본문, { status: 200 });
      }) as typeof fetch;

      const 약속 = 초안만들기("자료", { 키: 가짜키, 가져오기, 기다리기: 기다림없이 });
      await vi.advanceTimersByTimeAsync(60_000);
      const 결과 = await 약속;
      expect(채팅모델들).toEqual(["m/one:free", "m/two:free"]);
      expect(결과.성공).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("실패 원인 구분", () => {
  const 모델들 = ["m/one:free", "m/two:free", "m/three:free", "m/four:free"];

  async function 실패이유(계획: Parameters<typeof 가짜만들기>[0], 키 = 가짜키) {
    const 가짜 = 가짜만들기(계획);
    const 결과 = await 초안만들기("자료", { 키, 가져오기: 가짜.가져오기, 기다리기: 기다림없이 });
    expect(결과.성공).toBe(false);
    return { 이유: 결과.성공 ? "" : 결과.이유, 가짜 };
  }
  const 로그글 = () => JSON.stringify(vi.mocked(console.error).mock.calls);

  it("401이면 키 거부로 알리고 다른 모델을 더 시도하지 않는다", async () => {
    const { 이유, 가짜 } = await 실패이유([{ 상태: 401 }]);
    expect(이유).toBe("AI 키가 거부되었습니다(OpenRouter 응답 401)");
    expect(가짜.채팅모델들).toEqual(["m/one:free"]);
    expect(로그글()).toContain("m/one:free=응답 401");
  });

  it("응답 코드가 섞이면 모두 알린다(마지막 모델의 것만이 아니라)", async () => {
    const { 이유 } = await 실패이유([{ 상태: 429 }, { 상태: 429 }, { 상태: 500 }, { 상태: 404 }, { 상태: 404 }]);
    expect(이유).toBe("AI 응답을 쓸 수 없었습니다(원인: 응답 429, 응답 500, 응답 404)");
    for (const 모델 of 모델들) expect(로그글()).toContain(모델);
  });

  it("시간 초과, 연결 오류, 형식 오류를 구분한다", async () => {
    const 형식틀림 = { 상태: 200, 본문: { choices: [{ finish_reason: "length", message: { content: "" } }] } };
    const { 이유 } = await 실패이유(["시간초과", "연결오류", 형식틀림, 형식틀림]);
    expect(이유).toBe("AI 응답을 쓸 수 없었습니다(원인: 시간 초과, 연결 오류, 응답 형식 오류)");
    expect(로그글()).toContain("m/three:free=응답 형식 오류[finish_reason=length]");
  });

  it("200 응답 본문 안의 오류 코드를 응답 코드로 센다", async () => {
    const { 이유 } = await 실패이유([{ 상태: 200, 본문: { error: { code: 502, message: "x" } } }]);
    expect(이유).toBe("AI 응답을 쓸 수 없었습니다(원인: 응답 502)");
    expect(로그글()).toContain("응답 502[200 본문 안]");
  });

  it.each([
    ["말줄임표", 0x2026],
    ["한글", 0xac00],
    ["중간 줄바꿈", 0x0a],
    ["중간 공백", 0x20],
  ])("키에 쓸 수 없는 글자(%s)가 있으면 호출하지 않고 따로 알린다", async (_이름, 코드) => {
    const 키 = `test-secret${String.fromCharCode(코드)}secret`;
    const { 이유, 가짜 } = await 실패이유([{ 상태: 200, 본문: 좋은응답 }], 키);
    expect(이유).toBe("AI 키에 쓸 수 없는 글자가 있습니다(OPENROUTER_API_KEY를 다시 넣으세요)");
    expect(가짜.채팅모델들).toEqual([]);
    expect(로그글()).toContain("OPENROUTER_API_KEY에 쓸 수 없는 글자");
    expect(로그글()).not.toContain("secret");
  });

  it("키 앞뒤의 공백과 줄바꿈은 떼고 쓴다", async () => {
    const 가짜 = 가짜만들기([{ 상태: 200, 본문: 좋은응답 }]);
    const 키 = String.fromCharCode(0xfeff) + 가짜키 + String.fromCharCode(0x0d, 0x0a);
    const 보낸인증: (string | null)[] = [];
    const 가져오기 = (async (주소: string | URL | Request, 초기값?: RequestInit) => {
      if (초기값?.method === "POST") 보낸인증.push((초기값.headers as Record<string, string>).Authorization);
      return 가짜.가져오기(주소, 초기값);
    }) as typeof fetch;
    const 결과 = await 초안만들기("자료", { 키, 가져오기, 기다리기: 기다림없이 });
    expect(결과.성공).toBe(true);
    expect(보낸인증).toEqual([`Bearer ${가짜키}`]);
  });

  it("연결 오류는 로그에 원인 코드를 함께 남긴다", async () => {
    const 가져오기 = (async (주소: string | URL | Request) => {
      if (String(주소).endsWith("/models")) return new Response(JSON.stringify(모델목록));
      throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
    }) as typeof fetch;
    await 초안만들기("자료", { 키: 가짜키, 가져오기, 기다리기: 기다림없이 });
    expect(로그글()).toContain("연결 오류[TypeError ENOTFOUND]");
  });

  it("키가 없으면 로그에도 남긴다", async () => {
    await 실패이유([{ 상태: 200, 본문: 좋은응답 }], "");
    expect(로그글()).toContain("OPENROUTER_API_KEY 없음");
  });

  it("오류 메시지에 키가 들어 있어도 로그와 이유에 남지 않고, 키 모양 이상만 표시한다", async () => {
    const 이상한키 = '"test-secretsecret"';
    const 가져오기 = (async (주소: string | URL | Request) => {
      if (String(주소).endsWith("/models")) return new Response(JSON.stringify(모델목록));
      throw new TypeError(`Headers.append: "Bearer ${이상한키}" is an invalid header value.`);
    }) as typeof fetch;
    const 결과 = await 초안만들기("자료", { 키: 이상한키, 가져오기, 기다리기: 기다림없이 });
    expect(결과.성공).toBe(false);
    expect(로그글()).not.toContain("secretsecret");
    expect(JSON.stringify(결과)).not.toContain("secretsecret");
    expect(로그글()).toContain("키 모양 이상: 예");
  });
});
