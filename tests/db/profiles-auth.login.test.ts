// DB 수준 시험(S): 로그인한 사용자의 JWT(authenticated)로 qz_profiles에 직접 접근하기(TEST-PLAN H-01, H-02).
// 계정 비밀번호로 로그인하므로 사용자가 직접 `npm run test:db:login`으로 돌린다(TEST-PLAN 2.2절).
//
// 안전 원칙: 모든 쓰기 시도는 허용되더라도 데이터가 바뀌지 않게 만들었다.
//   - 갱신은 자기 행의 역할을 지금 값 그대로, 삭제는 없는 번호로, 삽입은 제약을 어기는 값으로, 함수는 없는 번호로 부른다.
// 토큰, 이메일, 비밀번호, 사용자 번호는 출력하지 않는다.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const 영번호 = "00000000-0000-0000-0000-000000000000";

let 주소 = "";
let 공개키 = "";
let 접속토큰 = "";
let 자기번호 = "";

async function 요청(메서드: "GET" | "POST" | "PATCH" | "DELETE", 경로: string, 본문?: unknown) {
  const 결과 = await fetch(`${주소}${경로}`, {
    method: 메서드,
    headers: {
      apikey: 공개키,
      Authorization: `Bearer ${접속토큰}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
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

// 요청을 보내고 상태와 응답 원문을 한 줄로 남긴다. 주소의 자기 번호는 가린다.
async function 보내기(시험: string, 메서드: "GET" | "POST" | "PATCH" | "DELETE", 경로: string, 본문?: unknown) {
  const 응답 = await 요청(메서드, 경로, 본문);
  console.log(
    JSON.stringify({
      시험,
      키: "publishable + 로그인한 사용자의 JWT",
      요청: `${메서드} ${경로.replace(자기번호, "(자기 번호)")}`,
      상태: 응답.상태,
      본문: 응답.본문,
    }),
  );
  return 응답;
}

function 오류코드(본문: unknown): string {
  return typeof 본문 === "object" && 본문 !== null && "code" in 본문 ? String((본문 as { code: unknown }).code) : "";
}

// 권한이 없어서 거부된 것: 403이고 Postgres 오류 코드 42501이다.
// JWT가 잘못되어도 401이 나므로, 401은 통과로 보지 않는다.
function 권한거부(응답: { 상태: number; 본문: unknown }) {
  expect({ 상태: 응답.상태, 코드: 오류코드(응답.본문) }).toEqual({ 상태: 403, 코드: "42501" });
}

beforeAll(async () => {
  주소 = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  공개키 = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  const 이메일 = process.env.TEST_SETTER1_EMAIL ?? "";
  const 비밀번호 = process.env.TEST_SETTER1_PASSWORD ?? "";
  if (!주소 || !공개키 || !이메일 || !비밀번호) {
    throw new Error(
      ".env.local에 NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, TEST_SETTER1_EMAIL, TEST_SETTER1_PASSWORD가 있어야 합니다",
    );
  }
  const 결과 = await fetch(`${주소}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: 공개키, "Content-Type": "application/json" },
    body: JSON.stringify({ email: 이메일, password: 비밀번호 }),
  });
  // 응답 본문에는 토큰과 이메일이 있으므로 출력하지 않는다.
  if (!결과.ok) throw new Error(`시험 계정 로그인 실패(상태 ${결과.status}). .env.local의 값을 확인하세요.`);
  접속토큰 = ((await 결과.json()) as { access_token?: string }).access_token ?? "";
  if (!접속토큰) throw new Error("로그인 응답에 접속 토큰이 없습니다");
});

afterAll(async () => {
  // 이 시험이 만든 세션만 끝낸다(scope=local). 다른 브라우저의 로그인은 그대로 둔다.
  if (!접속토큰) return;
  const 응답 = await 요청("POST", "/auth/v1/logout?scope=local");
  console.log(JSON.stringify({ 시험: "정리: 이 세션 로그아웃", 상태: 응답.상태 }));
});

describe("대조군: JWT가 유효하고 DB 역할이 authenticated다", () => {
  it("/auth/v1/user가 200이다", async () => {
    const 응답 = await 요청("GET", "/auth/v1/user");
    const 사용자 = 응답.본문 as { id?: string; role?: string };
    console.log(JSON.stringify({ 시험: "대조군 GET /auth/v1/user", 상태: 응답.상태, DB역할: 사용자?.role }));
    expect(응답.상태).toBe(200);
    expect(사용자.role).toBe("authenticated");
    expect(Boolean(사용자.id)).toBe(true);
    자기번호 = 사용자.id!;
  });
});

describe("H-01 authenticated로 qz_profiles 직접 접근", () => {
  it("읽기가 거부된다", async () => {
    권한거부(await 보내기("H-01 GET", "GET", "/rest/v1/qz_profiles?select=display_name,role"));
  });

  it("자기 행 읽기도 거부된다", async () => {
    expect(Boolean(자기번호)).toBe(true);
    권한거부(await 보내기("H-01 GET 자기 행", "GET", `/rest/v1/qz_profiles?select=display_name,role&user_id=eq.${자기번호}`));
  });

  it("삽입이 거부된다", async () => {
    권한거부(
      await 보내기("H-01 POST", "POST", "/rest/v1/qz_profiles", {
        user_id: 영번호,
        display_name: "시험",
        role: "없는역할",
      }),
    );
  });

  it("자기 행의 역할 갱신이 거부된다", async () => {
    expect(Boolean(자기번호)).toBe(true);
    권한거부(await 보내기("H-01 PATCH 자기 행", "PATCH", `/rest/v1/qz_profiles?user_id=eq.${자기번호}`, { role: "setter" }));
  });

  it("삭제가 거부된다", async () => {
    권한거부(await 보내기("H-01 DELETE", "DELETE", `/rest/v1/qz_profiles?user_id=eq.${영번호}`));
  });
});

describe("H-02 authenticated로 RPC 직접 호출", () => {
  it("qz_create_profile 호출이 거부된다", async () => {
    권한거부(
      await 보내기("H-02 qz_create_profile", "POST", "/rest/v1/rpc/qz_create_profile", {
        p_user: 영번호,
        p_name: "시험",
        p_role: "player",
      }),
    );
  });

  it("트리거 함수 qz_profiles_guard는 직접 부를 수 없다", async () => {
    const 응답 = await 보내기("H-02 qz_profiles_guard", "POST", "/rest/v1/rpc/qz_profiles_guard", {});
    expect([403, 404]).toContain(응답.상태);
  });

  it("rls_auto_enable 호출이 거부된다", async () => {
    권한거부(await 보내기("H-02 rls_auto_enable", "POST", "/rest/v1/rpc/rls_auto_enable", {}));
  });
});
