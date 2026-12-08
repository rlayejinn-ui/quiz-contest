// DB 수준 시험(S): qz_profiles의 접근 제한과 qz_create_profile(TEST-PLAN H-01, H-02, R-01).
//
// 안전 원칙: 모든 쓰기 시도는 허용되더라도 데이터가 바뀌지 않게 만들었다.
//   - 갱신은 같은 값으로(역할을 지금 값 그대로), 삭제는 없는 번호로, 삽입은 제약을 어기는 값으로 보낸다.
//   - 함수는 이미 프로필이 있는 사용자나 없는 사용자, 잘못된 입력으로만 부른다(성공하면 행이 생기는 호출은 없다).
// 요청마다 상태 코드와 응답 본문 원문을 한 줄(JSON)로 출력한다. 키 값과 사용자 번호는 출력하지 않는다.
import { beforeAll, describe, expect, it } from "vitest";

const 거부상태 = [401, 403];
const 거부또는없음 = [401, 403, 404];
const 영번호 = "00000000-0000-0000-0000-000000000000";

// 채점용 프로필(PLAN U6). 시험 전후로 이 표 그대로여야 한다.
const 기대프로필: Record<string, string> = {
  출제자1: "setter",
  출제자2: "setter",
  응시자1: "player",
  응시자2: "player",
  응시자3: "player",
};

// 채점용 이름의 행만 읽는다. 새 가입 흐름을 시험한 계정의 프로필은 지울 수 없어 DB에 남으므로(REVIEW-LOG 2026-12-08)
// 테이블 전체의 행 수를 가정하지 않는다. 다른 사람이 정한 표시 이름이 시험 출력에 남지 않게 하려는 것이기도 하다.
const 채점용조회 = `/rest/v1/qz_profiles?select=display_name,role&order=display_name&display_name=in.(${Object.keys(기대프로필)
  .map(encodeURIComponent)
  .join(",")})`;

type 키종류 = "publishable" | "secret";
type 응답 = { 상태: number; 본문: unknown };

let 주소 = "";
let 키: Record<키종류, string> = { publishable: "", secret: "" };

async function 보내기(
  시험: string,
  종류: 키종류,
  메서드: "GET" | "POST" | "PATCH" | "DELETE",
  경로: string,
  본문?: unknown,
  기록 = true,
): Promise<응답> {
  const 결과 = await fetch(`${주소}${경로}`, {
    method: 메서드,
    // 새 형식 키(sb_...)는 apikey 헤더로만 보낸다.
    headers: { apikey: 키[종류], "Content-Type": "application/json", Prefer: "return=minimal" },
    body: 본문 === undefined ? undefined : JSON.stringify(본문),
  });
  const 글 = await 결과.text();
  let 읽은본문: unknown = 글;
  try {
    읽은본문 = 글 === "" ? null : JSON.parse(글);
  } catch {
    // JSON이 아니면 글 그대로 둔다.
  }
  if (기록) {
    console.log(JSON.stringify({ 시험, 키: 종류, 요청: `${메서드} ${경로}`, 상태: 결과.status, 본문: 읽은본문 }));
  }
  return { 상태: 결과.status, 본문: 읽은본문 };
}

function 오류메시지(본문: unknown): string {
  return typeof 본문 === "object" && 본문 !== null && "message" in 본문 ? String((본문 as { message: unknown }).message) : "";
}

beforeAll(() => {
  주소 = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  키 = {
    publishable: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    secret: process.env.SUPABASE_SECRET_KEY ?? "",
  };
  if (!주소 || !키.publishable || !키.secret) {
    throw new Error(".env.local에 NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY가 있어야 합니다");
  }
});

describe("H-01 publishable 키로 qz_profiles 직접 접근", () => {
  it("읽기가 거부되고 행이 오지 않는다", async () => {
    const r = await 보내기("H-01 GET", "publishable", "GET", "/rest/v1/qz_profiles?select=display_name,role");
    expect(거부상태).toContain(r.상태);
    expect(Array.isArray(r.본문) && r.본문.length > 0).toBe(false);
  });

  it("삽입이 거부된다(제약을 어기는 값이라 허용되더라도 행이 생기지 않는다)", async () => {
    const r = await 보내기("H-01 POST", "publishable", "POST", "/rest/v1/qz_profiles", {
      user_id: 영번호,
      display_name: "시험",
      role: "없는역할",
    });
    expect(거부상태).toContain(r.상태);
  });

  it("갱신이 거부된다(역할을 지금 값 그대로 보내 허용되더라도 바뀌지 않는다)", async () => {
    const r = await 보내기(
      "H-01 PATCH",
      "publishable",
      "PATCH",
      `/rest/v1/qz_profiles?display_name=eq.${encodeURIComponent("응시자1")}`,
      { role: "player" },
    );
    expect(거부상태).toContain(r.상태);
  });

  it("삭제가 거부된다(없는 번호라 허용되더라도 지워지는 행이 없다)", async () => {
    const r = await 보내기("H-01 DELETE", "publishable", "DELETE", `/rest/v1/qz_profiles?user_id=eq.${영번호}`);
    expect(거부상태).toContain(r.상태);
  });

  // 로그인한 사용자의 JWT(authenticated)로 같은 요청을 보내는 변형은 채점용 계정의 비밀번호가 필요하다.
  // `.env.local`의 TEST_* 변수가 채워지면 추가한다. 지금은 시험하지 않았다.
  it.todo("authenticated(채점용 계정 JWT)로 같은 4가지 요청이 거부된다");
});

describe("H-02 publishable 키로 RPC 직접 호출", () => {
  it("qz_create_profile 호출이 거부된다(영번호라 허용되더라도 행이 생기지 않는다)", async () => {
    const r = await 보내기("H-02 qz_create_profile", "publishable", "POST", "/rest/v1/rpc/qz_create_profile", {
      p_user: 영번호,
      p_name: "시험",
      p_role: "player",
    });
    expect(거부또는없음).toContain(r.상태);
  });

  it("트리거 함수 qz_profiles_guard는 직접 부를 수 없다", async () => {
    const r = await 보내기("H-02 qz_profiles_guard", "publishable", "POST", "/rest/v1/rpc/qz_profiles_guard", {});
    expect(거부또는없음).toContain(r.상태);
  });

  it.todo("authenticated(채점용 계정 JWT)로 같은 호출이 거부된다");
});

describe("H-02 보완: qz_가 아닌 public 함수(Supabase가 만든 rls_auto_enable)", () => {
  // 「새 테이블에 RLS 자동 켜기」 설정이 만든 이벤트 트리거 함수다. 함수 권한이 비어 있어 기본값대로
  // anon이 실행할 수 있다고 보안 권고가 알려 왔다. 이벤트 트리거 함수는 직접 부를 수 없다고 알려져 있으므로
  // 실제로 직접 부르면 어떻게 되는지 확인한다(호출해도 얻는 데이터와 바뀌는 상태가 없어야 한다).
  it("publishable 키로 직접 부르면 오류이고 어떤 데이터도 오지 않는다", async () => {
    const r = await 보내기("H-02 rls_auto_enable", "publishable", "POST", "/rest/v1/rpc/rls_auto_enable", {});
    expect(r.상태).not.toBe(200);
    expect(r.상태).not.toBe(204);
  });
});

describe("R-01 secret 키(서버 코드의 권한)로 본 qz_profiles", () => {
  it("읽기는 된다: 열을 명시해 표시 이름과 역할만 읽고 채점용 프로필 5행이 맞다", async () => {
    const r = await 보내기("R-01 GET", "secret", "GET", 채점용조회);
    expect(r.상태).toBe(200);
    const 행들 = r.본문 as { display_name: string; role: string }[];
    const 읽은표 = Object.fromEntries(행들.map((행) => [행.display_name, 행.role]));
    expect(읽은표).toEqual(기대프로필);
    expect(행들).toHaveLength(5);
  });

  it("테이블에 직접 쓰기는 모두 거부된다(갱신, 삽입, 삭제)", async () => {
    const 갱신 = await 보내기(
      "R-01 PATCH role",
      "secret",
      "PATCH",
      `/rest/v1/qz_profiles?display_name=eq.${encodeURIComponent("응시자1")}`,
      { role: "player" },
    );
    expect(거부상태).toContain(갱신.상태);

    const 삽입 = await 보내기("R-01 POST", "secret", "POST", "/rest/v1/qz_profiles", {
      user_id: 영번호,
      display_name: "시험",
      role: "없는역할",
    });
    expect(거부상태).toContain(삽입.상태);

    const 삭제 = await 보내기("R-01 DELETE", "secret", "DELETE", `/rest/v1/qz_profiles?user_id=eq.${영번호}`);
    expect(거부상태).toContain(삭제.상태);
  });

  it("qz_create_profile을 이미 프로필이 있는 사용자에게 다시 부르면 거부된다(역할도 못 바꾼다)", async () => {
    // 응시자1의 번호는 메모리에서만 쓰고 출력하지 않는다.
    const 조회 = await 보내기(
      "R-01 번호 조회(출력 안 함)",
      "secret",
      "GET",
      `/rest/v1/qz_profiles?select=user_id&display_name=eq.${encodeURIComponent("응시자1")}`,
      undefined,
      false,
    );
    const 번호 = (조회.본문 as { user_id: string }[])[0]?.user_id;
    expect(번호).toBeTruthy();

    const r = await 보내기(
      "R-01 RPC 재호출(번호 가림)",
      "secret",
      "POST",
      "/rest/v1/rpc/qz_create_profile",
      { p_user: 번호, p_name: "재호출시험", p_role: "setter" },
      false,
    );
    // 사용자 번호는 증거 파일에 싣지 않으므로 요청 본문을 가리고 응답만 남긴다.
    console.log(JSON.stringify({ 시험: "R-01 RPC 재호출", 키: "secret", 요청: "POST /rest/v1/rpc/qz_create_profile {p_user:(응시자1의 번호), p_name:재호출시험, p_role:setter}", 상태: r.상태, 본문: r.본문 }));
    expect(r.상태).toBe(400);
    expect(오류메시지(r.본문)).toBe("qz:막힘:이미 프로필이 있어 역할을 다시 고를 수 없습니다");
  });

  it("qz_create_profile의 입력 거부: 잘못된 역할, 너무 긴 이름, 없는 사용자", async () => {
    const 역할 = await 보내기("R-01 RPC 잘못된 역할", "secret", "POST", "/rest/v1/rpc/qz_create_profile", {
      p_user: 영번호,
      p_name: "시험",
      p_role: "admin",
    });
    expect(역할.상태).toBe(400);
    expect(오류메시지(역할.본문)).toBe("qz:막힘:역할을 고르세요");

    const 이름 = await 보내기("R-01 RPC 긴 이름", "secret", "POST", "/rest/v1/rpc/qz_create_profile", {
      p_user: 영번호,
      p_name: "가".repeat(21),
      p_role: "player",
    });
    expect(이름.상태).toBe(400);
    expect(오류메시지(이름.본문)).toBe("qz:막힘:표시 이름은 1~20자여야 합니다");

    const 없는사용자 = await 보내기("R-01 RPC 없는 사용자", "secret", "POST", "/rest/v1/rpc/qz_create_profile", {
      p_user: 영번호,
      p_name: "시험",
      p_role: "player",
    });
    expect(없는사용자.상태).toBe(400);
    expect(오류메시지(없는사용자.본문)).toBe("qz:막힘:로그인이 필요합니다");
  });

  it("위 시험을 모두 거친 뒤에도 채점용 프로필 5행이 그대로다(다른 계정의 행은 보지 않는다)", async () => {
    const r = await 보내기("R-01 시험 뒤 GET", "secret", "GET", 채점용조회);
    expect(r.상태).toBe(200);
    const 행들 = r.본문 as { display_name: string; role: string }[];
    expect(Object.fromEntries(행들.map((행) => [행.display_name, 행.role]))).toEqual(기대프로필);
    expect(행들).toHaveLength(5);
  });
});
