// DB 수준 시험(S): 대회, 자료, 문항(마이그레이션 0003)을 실제 DB에 보낸다.
// TEST-PLAN H-01, H-02, H-07, H-12, H-13, B-04, B-05, B-10과 qz_normalize의 TS↔SQL 일치.
// 「시작한 대회」의 거부(H-06)는 시작한 대회를 지울 수 없어 여기서 만들지 않고 확인 SQL(db/checks, 롤백)로 본다.
//
// 안전 원칙: 여기서 만드는 대회는 모두 제목이 「[시험]」으로 시작하고 시작 전이며, 끝날 때 qz_delete_contest로 지운다.
// 사용자 번호와 키는 출력하지 않는다.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { 정규화 } from "../../src/lib/normalize";

const 영번호 = "00000000-0000-0000-0000-000000000000";
const 제목머리 = "[시험]";

type 키종류 = "publishable" | "secret";
type 응답 = { 상태: number; 본문: unknown };

let 주소 = "";
let 키: Record<키종류, string> = { publishable: "", secret: "" };
let 시계차 = 0; // DB 서버 시각 - 이 PC 시각(ms)
const 번호: Record<string, string> = {};
const 만든대회 = new Set<string>();

async function 보내기(종류: 키종류, 메서드: string, 경로: string, 본문?: unknown): Promise<응답> {
  const 결과 = await fetch(`${주소}${경로}`, {
    method: 메서드,
    headers: { apikey: 키[종류], "Content-Type": "application/json", Prefer: "return=representation" },
    body: 본문 === undefined ? undefined : JSON.stringify(본문),
  });
  const 글 = await 결과.text();
  let 읽은본문: unknown = 글;
  try {
    읽은본문 = 글 === "" ? null : JSON.parse(글);
  } catch {
    // JSON이 아니면 글 그대로 둔다.
  }
  return { 상태: 결과.status, 본문: 읽은본문 };
}

const rpc = (함수: string, 인자: unknown, 종류: 키종류 = "secret") => 보내기(종류, "POST", `/rest/v1/rpc/${함수}`, 인자);

function 기록(시험: string, r: 응답) {
  let 본문 = JSON.stringify(r.본문) ?? "";
  for (const 값 of Object.values(번호)) 본문 = 본문.replaceAll(값, "(사용자 번호)");
  console.log(JSON.stringify({ 시험, 상태: r.상태, 본문: 본문.length > 300 ? `${본문.slice(0, 300)}\u2026` : 본문 }));
}

const 메시지 = (r: 응답) =>
  typeof r.본문 === "object" && r.본문 !== null && "message" in r.본문 ? String((r.본문 as { message: unknown }).message) : "";

const 지금 = () => Date.now() + 시계차;
const 뒤 = (초: number) => new Date(지금() + 초 * 1000).toISOString();
const 하루 = 86_400;

function 막힘(시험: string, r: 응답, 사유: string | RegExp) {
  기록(시험, r);
  expect(r.상태).toBe(400);
  if (typeof 사유 === "string") expect(메시지(r)).toBe(`qz:막힘:${사유}`);
  else expect(메시지(r)).toMatch(사유);
}

function 성공(시험: string, r: 응답) {
  기록(시험, r);
  expect(r.상태, 메시지(r)).toBeLessThan(300);
}

async function 대회만들기(
  시험: string,
  옵션: { 누가?: string; 제목?: string; 시작초?: number; 길이초?: number; 자료?: string } = {},
): Promise<응답> {
  const 시작 = 지금() + (옵션.시작초 ?? 30 * 하루) * 1000;
  const r = await rpc("qz_create_contest", {
    p_setter: 옵션.누가 ?? 번호.출제자1,
    p_title: 옵션.제목 ?? `${제목머리} ${시험}`,
    p_starts: new Date(시작).toISOString(),
    p_ends: new Date(시작 + (옵션.길이초 ?? 600) * 1000).toISOString(),
    p_source: 옵션.자료 ?? "",
  });
  if (r.상태 < 300 && typeof r.본문 === "string") 만든대회.add(r.본문);
  return r;
}

type 문항입력 = Partial<{
  누가: string;
  문항: string | null;
  본문: string;
  선택지: unknown;
  정답: unknown;
  판단기준: string;
  근거: string;
  출처: string;
}>;

const 근거 = "물은 1기압에서 섭씨 100도에서 끓는다.";
const 자료 = `과학 상식.\n${근거}\n얼음은 섭씨 0도에서 녹는다.`;

function 문항저장(대회: string, 입력: 문항입력 = {}) {
  return rpc("qz_save_question", {
    p_setter: 입력.누가 ?? 번호.출제자1,
    p_contest: 대회,
    p_question: 입력.문항 ?? null,
    p_body: 입력.본문 ?? "1기압에서 물이 끓는 온도는?",
    p_choices: 입력.선택지 ?? ["90도", "100도", "110도", "120도"],
    p_correct: 입력.정답 ?? 2,
    p_criterion: 입력.판단기준 ?? "",
    p_evidence: 입력.근거 ?? 근거,
    p_evidence_source: 입력.출처 ?? "과학 교과서",
  });
}

const 승인 = (문항: unknown, 누가 = 번호.출제자1, 승인함 = true) =>
  rpc("qz_set_approval", { p_setter: 누가, p_question: 문항, p_approve: 승인함 });

beforeAll(async () => {
  주소 = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  키 = {
    publishable: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    secret: process.env.SUPABASE_SECRET_KEY ?? "",
  };
  if (!주소 || !키.publishable || !키.secret) {
    throw new Error(".env.local에 NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY가 있어야 합니다");
  }
  const 머리 = await fetch(`${주소}/rest/v1/`, { headers: { apikey: 키.secret } });
  const 서버시각 = Date.parse(머리.headers.get("date") ?? "");
  if (!Number.isNaN(서버시각)) 시계차 = 서버시각 - Date.now();

  for (const 이름 of ["출제자1", "출제자2", "응시자1"]) {
    const r = await 보내기("secret", "GET", `/rest/v1/qz_profiles?select=user_id&display_name=eq.${encodeURIComponent(이름)}`);
    const 값 = (r.본문 as { user_id: string }[])[0]?.user_id;
    if (!값) throw new Error(`채점용 프로필 ${이름}이(가) 없습니다`);
    번호[이름] = 값;
  }
});

afterAll(async () => {
  // 어느 시험에서 실패해도 만든 대회를 지운다.
  let 실패 = 0;
  for (const 대회 of 만든대회) {
    for (const 누가 of [번호.출제자1, 번호.출제자2]) {
      const r = await rpc("qz_delete_contest", { p_setter: 누가, p_contest: 대회 });
      if (r.상태 < 300) break;
      if (누가 === 번호.출제자2) 실패 += 1;
    }
  }
  const 남은 = await 보내기("secret", "GET", `/rest/v1/qz_contests?select=title&title=like.${encodeURIComponent(제목머리)}*`);
  console.log(JSON.stringify({ 시험: "정리", 만든: 만든대회.size, 삭제실패: 실패, 남은시험대회: (남은.본문 as unknown[]).length }));
});

describe("H-01, H-02 publishable 키로 새 테이블과 함수에 직접 접근", () => {
  for (const 표 of ["qz_contests", "qz_contest_sources", "qz_questions"]) {
    it(`${표}: 읽기, 삽입, 갱신, 삭제가 모두 거부된다`, async () => {
      const 열 = 표 === "qz_contests" ? "id" : "contest_id";
      for (const [메서드, 경로, 본문] of [
        ["GET", `/rest/v1/${표}?select=${열}`, undefined],
        ["POST", `/rest/v1/${표}`, {}],
        ["PATCH", `/rest/v1/${표}?${열}=eq.${영번호}`, {}],
        ["DELETE", `/rest/v1/${표}?${열}=eq.${영번호}`, undefined],
      ] as const) {
        const r = await 보내기("publishable", 메서드, 경로, 본문);
        기록(`H-01 ${메서드} ${표}`, r);
        expect([401, 403]).toContain(r.상태);
      }
    });
  }

  it("새 RPC 11개 이하가 모두 거부된다(영번호라 허용되더라도 바뀌는 것이 없다)", async () => {
    const 호출들: [string, unknown][] = [
      ["qz_contests_public", {}],
      ["qz_create_contest", { p_setter: 영번호, p_title: "x", p_starts: 뒤(하루), p_ends: 뒤(하루 + 600) }],
      ["qz_update_contest", { p_setter: 영번호, p_contest: 영번호, p_title: "x", p_starts: 뒤(하루), p_ends: 뒤(하루 + 600) }],
      ["qz_delete_contest", { p_setter: 영번호, p_contest: 영번호 }],
      ["qz_save_source", { p_setter: 영번호, p_contest: 영번호, p_source: "x" }],
      ["qz_delete_question", { p_setter: 영번호, p_question: 영번호 }],
      ["qz_set_approval", { p_setter: 영번호, p_question: 영번호, p_approve: true }],
      ["qz_normalize", { p_text: "x" }],
    ];
    for (const [함수, 인자] of 호출들) {
      const r = await rpc(함수, 인자, "publishable");
      기록(`H-02 ${함수}`, r);
      expect([401, 403, 404]).toContain(r.상태);
    }
  });

  it("secret 키로도 테이블에 직접 쓸 수 없다(함수로만 쓴다)", async () => {
    for (const 표 of ["qz_contests", "qz_contest_sources", "qz_questions"]) {
      const r = await 보내기("secret", "POST", `/rest/v1/${표}`, {});
      기록(`R-01 secret POST ${표}`, r);
      expect([401, 403]).toContain(r.상태);
    }
  });
});

describe("B-04 대회 길이, B-05 시작 시각", () => {
  it("5분 59초와 24시간 1초는 거부, 6분과 24시간은 저장", async () => {
    막힘("B-04 359초", await 대회만들기("B-04", { 길이초: 359 }), "대회 길이는 6분 이상이어야 합니다");
    막힘("B-04 86401초", await 대회만들기("B-04", { 길이초: 하루 + 1 }), "대회 길이는 24시간 이하여야 합니다");
    성공("B-04 360초", await 대회만들기("B-04 6분", { 길이초: 360 }));
    성공("B-04 86400초", await 대회만들기("B-04 24시간", { 길이초: 하루 }));
  });

  it("지금보다 5초 앞선 시작은 거부, 2분 뒤 시작은 저장", async () => {
    막힘("B-05 과거", await 대회만들기("B-05 과거", { 시작초: -5 }), "시작 시각은 지금보다 뒤여야 합니다");
    const r = await 대회만들기("B-05 미래", { 시작초: 120 });
    성공("B-05 미래", r);
    // 시작해 버리면 지울 수 없으므로 바로 지운다.
    성공("B-05 정리", await rpc("qz_delete_contest", { p_setter: 번호.출제자1, p_contest: r.본문 }));
    만든대회.delete(r.본문 as string);
  });
});

describe("B-10 입력 길이 경계", () => {
  let 대회 = "";
  it("시험용 대회", async () => {
    const r = await 대회만들기("B-10");
    성공("B-10 대회", r);
    대회 = r.본문 as string;
  });

  it("자료 20000자는 저장, 20001자는 막힘", async () => {
    성공("B-10 자료 20000", await rpc("qz_save_source", { p_setter: 번호.출제자1, p_contest: 대회, p_source: "가".repeat(20000) }));
    막힘(
      "B-10 자료 20001",
      await rpc("qz_save_source", { p_setter: 번호.출제자1, p_contest: 대회, p_source: "가".repeat(20001) }),
      "자료는 20000자 이하여야 합니다",
    );
  });

  it("제목 100자는 저장, 101자는 막힘", async () => {
    성공("B-10 제목 100", await 대회만들기("B-10", { 제목: 제목머리 + "가".repeat(100 - 제목머리.length) }));
    막힘("B-10 제목 101", await 대회만들기("B-10", { 제목: 제목머리 + "가".repeat(101 - 제목머리.length) }), /qz:막힘:입력을 확인하세요\(대회 이름/);
  });

  it("본문, 선택지, 판단 기준, 근거 문장, 근거의 출처의 상한과 상한 + 1", async () => {
    const 경우들: [string, number, (글: string) => 문항입력][] = [
      ["본문", 500, (글) => ({ 본문: 글 })],
      ["선택지", 200, (글) => ({ 선택지: [글, "b", "c", "d"] })],
      ["판단 기준", 300, (글) => ({ 판단기준: 글 })],
      ["근거 문장", 1000, (글) => ({ 근거: 글 })],
      ["근거의 출처", 300, (글) => ({ 출처: 글 })],
    ];
    for (const [이름, 상한, 입력] of 경우들) {
      성공(`B-10 ${이름} ${상한}`, await 문항저장(대회, 입력("가".repeat(상한))));
      막힘(`B-10 ${이름} ${상한 + 1}`, await 문항저장(대회, 입력("가".repeat(상한 + 1))), /^qz:막힘:입력을 확인하세요/);
    }
  });
});

describe("H-07 승인 조건(함수를 직접 불러도 막힌다)", () => {
  let 대회 = "";
  it("자료가 있는 시험용 대회", async () => {
    const r = await 대회만들기("H-07", { 자료 });
    성공("H-07 대회", r);
    대회 = r.본문 as string;
  });

  for (const 표현 of ["가장", "최초", "최고", "제일", "최대", "최소"]) {
    for (const 자리 of ["본문", "선택지"]) {
      it(`${자리}의 「${표현}」: 판단 기준이 없으면(공백만 포함) 막힘, 있으면 승인`, async () => {
        const 입력: 문항입력 =
          자리 === "본문" ? { 본문: `${표현} 알맞은 온도는?` } : { 선택지: [`${표현} 낮은 값`, "100도", "110도", "120도"] };
        const 저장 = await 문항저장(대회, { ...입력, 판단기준: "  " });
        성공(`H-07 ${자리} ${표현} 저장`, 저장);
        막힘(`H-07 ${자리} ${표현} 승인`, await 승인(저장.본문), /최상급 표현이 있어 판단 기준이 필요합니다/);
        성공(`H-07 ${자리} ${표현} 기준 추가`, await 문항저장(대회, { ...입력, 문항: 저장.본문 as string, 판단기준: "2026년 교과서 기준" }));
        성공(`H-07 ${자리} ${표현} 승인`, await 승인(저장.본문));
      });
    }
  }

  it("근거 문장 한 글자 다름, 근거의 출처 없음, 선택지 공백만 다름은 막힘", async () => {
    for (const [이름, 입력, 사유] of [
      ["근거 한 글자", { 근거: 근거.replace("100", "101") }, /근거 문장이 자료에 없습니다/],
      ["출처 없음", { 출처: "   " }, /근거의 출처가 비어 있습니다/],
      ["선택지 중복", { 선택지: ["1 0", "1  0", "c", "d"] }, /선택지 4개가 서로 달라야 합니다/],
    ] as const) {
      const 저장 = await 문항저장(대회, { ...입력, 선택지: "선택지" in 입력 ? [...입력.선택지] : undefined });
      성공(`H-07 ${이름} 저장`, 저장);
      막힘(`H-07 ${이름} 승인`, await 승인(저장.본문), 사유);
    }
  });

  it("출처가 빈 초안(AI 초안)은 출처만 채워 고치면 승인되고 다른 칸은 그대로다", async () => {
    const 저장 = await 문항저장(대회, { 출처: "" });
    성공("H-07 출처 빈 초안", 저장);
    const 읽기 = async () =>
      (
        await 보내기(
          "secret",
          "GET",
          `/rest/v1/qz_questions?select=body,choices,correct_choice,criterion,evidence,evidence_source,approved&id=eq.${저장.본문}`,
        )
      ).본문 as Record<string, unknown>[];
    const [앞] = await 읽기();
    막힘("H-07 출처 채우기 전 승인", await 승인(저장.본문), /근거의 출처가 비어 있습니다/);
    성공("H-07 출처 채우기", await 문항저장(대회, { 문항: 저장.본문 as string, 출처: "가상 안내문" }));
    const [뒤] = await 읽기();
    expect(뒤).toEqual({ ...앞, evidence_source: "가상 안내문" });
    성공("H-07 출처 채운 뒤 승인", await 승인(저장.본문));
  });
});

describe("H-12 역할과 소유, H-13 입력 검증", () => {
  let 대회 = "";
  let 문항 = "";
  it("출제자1의 대회와 문항", async () => {
    const r = await 대회만들기("H-12", { 자료 });
    성공("H-12 대회", r);
    대회 = r.본문 as string;
    const q = await 문항저장(대회);
    성공("H-12 문항", q);
    문항 = q.본문 as string;
  });

  it("응시자와 외부인의 개최, 문항 저장, 승인이 거부된다", async () => {
    막힘("H-12 응시자 개최", await 대회만들기("H-12", { 누가: 번호.응시자1 }), "출제자만 대회를 열 수 있습니다");
    막힘("H-12 없는 사용자 개최", await 대회만들기("H-12", { 누가: 영번호 }), /^qz:막힘:/);
    막힘("H-12 응시자 문항", await 문항저장(대회, { 누가: 번호.응시자1 }), "출제자만 할 수 있습니다");
    막힘("H-12 응시자 승인", await 승인(문항, 번호.응시자1), "출제자만 할 수 있습니다");
  });

  it("다른 출제자의 수정, 삭제, 자료, 문항, 승인이 거부된다", async () => {
    const 남 = 번호.출제자2;
    const 사유 = "자기 대회만 바꿀 수 있습니다";
    막힘(
      "H-12 남 수정",
      await rpc("qz_update_contest", { p_setter: 남, p_contest: 대회, p_title: "x", p_starts: 뒤(하루), p_ends: 뒤(하루 + 600) }),
      사유,
    );
    막힘("H-12 남 자료", await rpc("qz_save_source", { p_setter: 남, p_contest: 대회, p_source: "x" }), 사유);
    막힘("H-12 남 문항 추가", await 문항저장(대회, { 누가: 남 }), 사유);
    막힘("H-12 남 승인", await 승인(문항, 남), 사유);
    막힘("H-12 남 문항 삭제", await rpc("qz_delete_question", { p_setter: 남, p_question: 문항 }), 사유);
    막힘("H-12 남 대회 삭제", await rpc("qz_delete_contest", { p_setter: 남, p_contest: 대회 }), 사유);
  });

  it("정답 번호 0, 5와 선택지 3개, 5개는 막힘이고 숫자가 아닌 값과 소수는 오류다", async () => {
    막힘("H-13 정답 0", await 문항저장(대회, { 정답: 0 }), /정답 번호는 1~4/);
    막힘("H-13 정답 5", await 문항저장(대회, { 정답: 5 }), /정답 번호는 1~4/);
    막힘("H-13 선택지 3", await 문항저장(대회, { 선택지: ["a", "b", "c"] }), /선택지는 4개/);
    막힘("H-13 선택지 5", await 문항저장(대회, { 선택지: ["a", "b", "c", "d", "e"] }), /선택지는 4개/);
    for (const 정답 of ["a", 1.5]) {
      const r = await 문항저장(대회, { 정답 });
      기록(`H-13 정답 ${JSON.stringify(정답)}`, r);
      expect(r.상태).toBe(400);
    }
  });

  it("없는 문항 번호는 막힘이다", async () => {
    // 승인과 삭제는 문항에서 대회를 찾으므로 문항이 없으면 「대회를 찾을 수 없습니다」다(0003의 주석).
    막힘("H-13 없는 문항 승인", await 승인(영번호), "대회를 찾을 수 없습니다");
    막힘("H-13 없는 문항 수정", await 문항저장(대회, { 문항: 영번호 }), "문항을 찾을 수 없습니다");
  });

  it("목록 함수는 정해진 열만 돌려준다(이메일과 사용자 번호 없음)", async () => {
    const r = await rpc("qz_contests_public", { p_contest: 대회 });
    기록("R 목록 열", r);
    const 행 = (r.본문 as Record<string, unknown>[])[0];
    expect(Object.keys(행).sort()).toEqual(["approved_count", "ends_at", "id", "setter_name", "stage", "starts_at", "title"]);
    expect(JSON.stringify(행)).not.toContain(번호.출제자1);
  });
});

describe("qz_normalize(SQL)와 정규화(TS)가 같은 결과를 낸다", () => {
  const 문자들 = [
    "\t", "\n", "\v", "\f", "\r", " ", "\u00a0", "\u1680", "\u2000", "\u200a", "\u2028", "\u2029", "\u202f", "\u205f",
    "\u3000", "\ufeff", "\u0085", "\u180e", "\u200b",
  ];
  it(`공백 후보 ${문자들.length}개를 앞, 가운데(두 번), 뒤에 넣어 비교한다`, async () => {
    const 다른것: string[] = [];
    for (const 문자 of 문자들) {
      const 글 = `${문자}가${문자}${문자}나${문자}`;
      const r = await rpc("qz_normalize", { p_text: 글 });
      if (r.상태 !== 200) 기록("normalize 직접 호출(secret 키)", r);
      expect(r.상태).toBe(200);
      if (r.본문 !== 정규화(글)) 다른것.push(`U+${문자.charCodeAt(0).toString(16).padStart(4, "0")}`);
    }
    console.log(JSON.stringify({ 시험: "normalize 일치", 비교: 문자들.length, 다른것 }));
    expect(다른것).toEqual([]);
  });
});
