// DB 수준 시험(S): 로그인한 응시자의 JWT(authenticated)로 응시 테이블과 함수에 직접 접근하기(TEST-PLAN H-01, H-02).
// 계정 비밀번호로 로그인하므로 사용자가 직접 `npm run test:db:login`으로 돌린다(TEST-PLAN 2.2절).
// 안전 원칙: 없는 번호(0)와 자기 번호의 읽기만 쓴다. 허용되더라도 바뀌는 행이 없다. 토큰, 이메일, 비밀번호, 사용자 번호는 출력하지 않는다.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const 영번호 = "00000000-0000-0000-0000-000000000000";
let 주소 = "";
let 공개키 = "";
let 접속토큰 = "";
let 자기번호 = "";

async function 보내기(시험: string, 메서드: string, 경로: string, 본문?: unknown) {
  const 결과 = await fetch(`${주소}${경로}`, {
    method: 메서드,
    headers: { apikey: 공개키, Authorization: `Bearer ${접속토큰}`, "Content-Type": "application/json" },
    body: 본문 === undefined ? undefined : JSON.stringify(본문),
  });
  const 글 = await 결과.text();
  const 가린글 = 자기번호 ? 글.replaceAll(자기번호, "(자기 번호)") : 글;
  const 가린경로 = 자기번호 ? 경로.replace(자기번호, "(자기 번호)") : 경로;
  console.log(JSON.stringify({ 시험, 요청: `${메서드} ${가린경로}`, 상태: 결과.status, 본문: 가린글.slice(0, 200) }));
  let 코드 = "";
  try {
    코드 = String((JSON.parse(글) as { code?: unknown }).code ?? "");
  } catch {
    // 본문이 JSON이 아니면 코드는 빈 값이다.
  }
  return { 상태: 결과.status, 코드 };
}

const 권한거부 = (응답: { 상태: number; 코드: string }) => expect(응답).toEqual({ 상태: 403, 코드: "42501" });

beforeAll(async () => {
  주소 = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  공개키 = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  const 이메일 = process.env.TEST_PLAYER1_EMAIL ?? "";
  const 비밀번호 = process.env.TEST_PLAYER1_PASSWORD ?? "";
  if (!주소 || !공개키 || !이메일 || !비밀번호) {
    throw new Error(".env.local에 주소, publishable 키, TEST_PLAYER1_EMAIL, TEST_PLAYER1_PASSWORD가 있어야 합니다");
  }
  const 결과 = await fetch(`${주소}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: 공개키, "Content-Type": "application/json" },
    body: JSON.stringify({ email: 이메일, password: 비밀번호 }),
  });
  // 응답 본문에는 토큰과 이메일이 있으므로 출력하지 않는다.
  if (!결과.ok) throw new Error(`시험 계정 로그인 실패(상태 ${결과.status}). .env.local의 값을 확인하세요.`);
  const 몸 = (await 결과.json()) as { access_token?: string; user?: { id?: string } };
  접속토큰 = 몸.access_token ?? "";
  자기번호 = 몸.user?.id ?? "";
  if (!접속토큰 || !자기번호) throw new Error("로그인 응답에 토큰이나 사용자 번호가 없습니다");
});

afterAll(async () => {
  // 이 시험이 만든 세션만 끝낸다. 다른 브라우저의 로그인은 그대로 둔다.
  if (접속토큰) await 보내기("정리: 이 세션 로그아웃", "POST", "/auth/v1/logout?scope=local");
});

describe("H-01 로그인한 응시자의 응시 테이블 직접 접근", () => {
  it("qz_attempts: 자기 행 읽기, 점수 고치기, 넣기, 지우기가 거부된다", async () => {
    권한거부(await 보내기("H-01", "GET", `/rest/v1/qz_attempts?select=score&player_id=eq.${자기번호}`));
    권한거부(await 보내기("H-01", "PATCH", `/rest/v1/qz_attempts?id=eq.${영번호}`, { score: 20 }));
    권한거부(await 보내기("H-01", "POST", "/rest/v1/qz_attempts", { contest_id: 영번호, player_id: 자기번호, layout: [] }));
    권한거부(await 보내기("H-01", "DELETE", `/rest/v1/qz_attempts?id=eq.${영번호}`));
  });
  it("qz_responses: 읽기와 쓰기가 거부된다", async () => {
    권한거부(await 보내기("H-01", "GET", "/rest/v1/qz_responses?select=choice&limit=1"));
    권한거부(await 보내기("H-01", "POST", "/rest/v1/qz_responses", { attempt_id: 영번호, question_id: 영번호, choice: 1 }));
  });
});

describe("H-02 로그인한 응시자의 응시 함수 직접 호출", () => {
  const 함수인자: Record<string, () => unknown> = {
    qz_start_attempt: () => ({ p_player: 자기번호, p_contest: 영번호 }),
    qz_attempt_view: () => ({ p_player: 자기번호, p_contest: 영번호 }),
    qz_submit_attempt: () => ({ p_player: 자기번호, p_attempt: 영번호, p_answers: [] }),
    qz_record_leave: () => ({ p_player: 자기번호, p_attempt: 영번호 }),
    qz_my_answers: () => ({ p_player: 자기번호, p_contest: 영번호 }),
    qz_leaderboard: () => ({ p_contest: 영번호 }),
    qz_setter_attempts: () => ({ p_setter: 자기번호, p_contest: 영번호 }),
  };
  for (const [함수, 인자] of Object.entries(함수인자)) {
    it(`${함수} 거부`, async () => {
      권한거부(await 보내기("H-02", "POST", `/rest/v1/rpc/${함수}`, 인자()));
    });
  }
});
