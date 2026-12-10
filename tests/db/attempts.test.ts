// DB 수준 시험(S): 응시 테이블과 함수(마이그레이션 0006)를 화면을 거치지 않고 부른다(TEST-PLAN H-01, H-02, H-04).
// 데이터를 만들지도 바꾸지도 않는다. 없는 번호(0)만 쓰므로 혹시 받아들여져도 바뀌는 행이 없다.
// 키는 출력하지 않는다.
import { beforeAll, describe, expect, it } from "vitest";

const 영번호 = "00000000-0000-0000-0000-000000000000";
type 키종류 = "publishable" | "secret";

let 주소 = "";
const 키: Record<키종류, string> = { publishable: "", secret: "" };

beforeAll(() => {
  주소 = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  키.publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  키.secret = process.env.SUPABASE_SECRET_KEY ?? "";
  if (!주소 || !키.publishable || !키.secret) throw new Error(".env.local에 주소와 키 2개가 있어야 합니다");
});

async function 보내기(시험: string, 종류: 키종류, 메서드: string, 경로: string, 본문?: unknown) {
  const 결과 = await fetch(`${주소}/rest/v1/${경로}`, {
    method: 메서드,
    headers: { apikey: 키[종류], "Content-Type": "application/json", Prefer: "return=representation" },
    body: 본문 === undefined ? undefined : JSON.stringify(본문),
  });
  const 글 = await 결과.text();
  console.log(JSON.stringify({ 시험, 키: 종류, 요청: `${메서드} ${경로}`, 상태: 결과.status, 본문: 글.slice(0, 200) }));
  return { 상태: 결과.status, 글 };
}

const 거부 = (r: { 상태: number }) => expect([401, 403, 404]).toContain(r.상태);

const 함수인자: Record<string, unknown> = {
  qz_start_attempt: { p_player: 영번호, p_contest: 영번호 },
  qz_attempt_view: { p_player: 영번호, p_contest: 영번호 },
  qz_submit_attempt: { p_player: 영번호, p_attempt: 영번호, p_answers: [] },
  qz_record_leave: { p_player: 영번호, p_attempt: 영번호 },
  qz_my_answers: { p_player: 영번호, p_contest: 영번호 },
  qz_leaderboard: { p_contest: 영번호 },
  qz_setter_attempts: { p_setter: 영번호, p_contest: 영번호 },
};

describe("H-01 publishable 키로 응시 테이블 직접 접근", () => {
  for (const 표 of ["qz_attempts", "qz_responses"]) {
    it(`${표}: 읽기와 쓰기 거부`, async () => {
      거부(await 보내기("H-01", "publishable", "GET", `${표}?select=*&limit=1`));
      거부(await 보내기("H-01", "publishable", "POST", 표, {}));
      거부(await 보내기("H-01", "publishable", "PATCH", `${표}?${표 === "qz_attempts" ? "id" : "attempt_id"}=eq.${영번호}`, 표 === "qz_attempts" ? { score: 100 } : { choice: 1 }));
      거부(await 보내기("H-01", "publishable", "DELETE", `${표}?${표 === "qz_attempts" ? "id" : "attempt_id"}=eq.${영번호}`));
    });
  }
});

describe("H-02 publishable 키로 응시 함수 직접 호출", () => {
  for (const [함수, 인자] of Object.entries(함수인자)) {
    it(`${함수} 거부`, async () => {
      거부(await 보내기("H-02", "publishable", "POST", `rpc/${함수}`, 인자));
    });
  }
});

describe("H-04 secret 키로도 점수와 답을 직접 쓸 수 없음", () => {
  it("qz_attempts의 점수, 시각, 이탈 횟수 직접 수정 거부", async () => {
    거부(await 보내기("H-04", "secret", "PATCH", `qz_attempts?id=eq.${영번호}`, { score: 100, leave_count: 0, submitted_at: "2026-01-01T00:00:00Z" }));
  });
  it("qz_attempts 직접 삽입과 삭제 거부", async () => {
    거부(await 보내기("H-04", "secret", "POST", "qz_attempts", { contest_id: 영번호, player_id: 영번호, layout: [] }));
    거부(await 보내기("H-04", "secret", "DELETE", `qz_attempts?id=eq.${영번호}`));
  });
  it("qz_responses 직접 쓰기 거부", async () => {
    거부(await 보내기("H-04", "secret", "POST", "qz_responses", { attempt_id: 영번호, question_id: 영번호, choice: 1 }));
    거부(await 보내기("H-04", "secret", "PATCH", `qz_responses?attempt_id=eq.${영번호}`, { choice: 1 }));
  });
});
