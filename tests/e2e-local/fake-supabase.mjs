// 시험용 가짜 Supabase(TEST-PLAN 2.6절). 로컬 앱이 부르는 주소만 메모리에서 흉내 낸다.
// 실제 키, 계정, 데이터를 쓰지 않는다. DB 규칙(트리거, 권한)은 흉내 내지 않는다.
// 대회 함수는 화면 시험에 필요한 만큼만 흉내 낸다. 규칙 판정(길이, 소유, 승인 조건)의 시험은 S(tests/db)가 한다.
// 승인은 「근거의 출처가 비었으면 거부」 하나만 흉내 내, 거부 문구가 화면에 보이는지 확인할 수 있게 한다.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const 포트 = Number(process.env.FAKE_SUPABASE_PORT ?? 54399);

// 프로필이 이미 있는 이메일 계정들(E-03과 P 시험의 예행연습). 시험 코드의 값과 같아야 한다. 이 가짜 서버 밖에서는 뜻이 없는 값이다.
const 이메일계정들 = [
  { 번호: randomUUID(), 이메일: "player@fake.test", 비밀번호: "fake-password", 이름: "시험응시자", 역할: "player" },
  { 번호: randomUUID(), 이메일: "setter@fake.test", 비밀번호: "fake-password", 이름: "시험출제자", 역할: "setter" },
];
const 사용자들 = new Map(이메일계정들.map((계정) => [계정.번호, { 이메일: 계정.이메일 }]));
const 프로필들 = new Map(이메일계정들.map((계정) => [계정.번호, { display_name: 계정.이름, role: 계정.역할 }]));
const 접속표 = new Map(); // access_token → 사용자 번호
const 갱신표 = new Map(); // refresh_token → 사용자 번호
const 인증코드 = new Map(); // code → 사용자 번호

const 대회들 = new Map(); // 번호 → {id, setter_id, title, starts_at, ends_at, source}
const 문항들 = new Map(); // 번호 → qz_questions의 행

const base64url = (값) => Buffer.from(typeof 값 === "string" ? 값 : JSON.stringify(값)).toString("base64url");

function 사용자모양(번호) {
  return {
    id: 번호,
    aud: "authenticated",
    role: "authenticated",
    email: 사용자들.get(번호).이메일,
    app_metadata: {},
    user_metadata: {},
    identities: [],
    created_at: new Date().toISOString(),
  };
}

function 세션만들기(번호) {
  const 지금 = Math.floor(Date.now() / 1000);
  const 만료 = 지금 + 3600;
  const access_token = [
    base64url({ alg: "HS256", typ: "JWT" }),
    base64url({ sub: 번호, aud: "authenticated", role: "authenticated", iat: 지금, exp: 만료, session_id: randomUUID() }),
    base64url("fake-signature"),
  ].join(".");
  const refresh_token = randomUUID();
  접속표.set(access_token, 번호);
  갱신표.set(refresh_token, 번호);
  return { access_token, refresh_token, token_type: "bearer", expires_in: 3600, expires_at: 만료, user: 사용자모양(번호) };
}

function 보내기(응답, 상태, 본문) {
  응답.writeHead(상태, { "Content-Type": "application/json" });
  응답.end(본문 === undefined ? "" : JSON.stringify(본문));
}

async function 본문읽기(요청) {
  let 글 = "";
  for await (const 조각 of 요청) 글 += 조각;
  return 글 ? JSON.parse(글) : {};
}

createServer(async (요청, 응답) => {
  const 주소 = new URL(요청.url, `http://127.0.0.1:${포트}`);
  const 경로 = 주소.pathname;
  const 토큰 = (요청.headers.authorization ?? "").replace(/^Bearer /, "");

  if (경로 === "/health") return 보내기(응답, 200, { ok: true });

  // 실제 접근 설정처럼, publishable 키로 DB에 직접 오는 요청은 권한 오류다(로그인했으면 403, 아니면 401).
  // FAKE_SUPABASE_OPEN은 db-login-rehearsal.mjs가 「열린 권한을 시험이 잡는가」를 볼 때만 쓴다.
  if (경로.startsWith("/rest/v1/") && 요청.headers.apikey === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    if (!process.env.FAKE_SUPABASE_OPEN) {
      return 보내기(응답, 접속표.has(토큰) ? 403 : 401, { code: "42501", message: "permission denied" });
    }
  }

  // 깃허브 인증 왕복: 인증 화면 없이 새 사용자를 만들고 코드를 붙여 앱으로 돌려보낸다.
  if (경로 === "/auth/v1/authorize") {
    const 번호 = randomUUID();
    사용자들.set(번호, { 이메일: `github-${번호.slice(0, 8)}@fake.test` });
    const 코드 = randomUUID();
    인증코드.set(코드, 번호);
    const 돌아갈곳 = new URL(주소.searchParams.get("redirect_to"));
    돌아갈곳.searchParams.set("code", 코드);
    응답.writeHead(302, { Location: 돌아갈곳.toString() });
    return 응답.end();
  }

  if (경로 === "/auth/v1/token") {
    const 본문 = await 본문읽기(요청);
    const 방식 = 주소.searchParams.get("grant_type");
    let 번호;
    if (방식 === "pkce") 번호 = 인증코드.get(본문.auth_code);
    if (방식 === "refresh_token") 번호 = 갱신표.get(본문.refresh_token);
    if (방식 === "password") {
      번호 = 이메일계정들.find((계정) => 계정.이메일 === 본문.email && 계정.비밀번호 === 본문.password)?.번호;
    }
    if (!번호) return 보내기(응답, 400, { code: "invalid_credentials", message: "Invalid login credentials" });
    return 보내기(응답, 200, 세션만들기(번호));
  }

  if (경로 === "/auth/v1/user") {
    const 번호 = 접속표.get(토큰);
    return 번호 ? 보내기(응답, 200, 사용자모양(번호)) : 보내기(응답, 401, { code: "bad_jwt", message: "invalid token" });
  }

  if (경로 === "/auth/v1/logout") {
    접속표.delete(토큰);
    응답.writeHead(204);
    return 응답.end();
  }

  if (경로 === "/rest/v1/qz_profiles" && 요청.method === "GET") {
    const 번호 = (주소.searchParams.get("user_id") ?? "").replace(/^eq\./, "");
    const 행 = 프로필들.get(번호);
    return 보내기(응답, 200, 행 ? [행] : []);
  }

  if (경로 === "/rest/v1/rpc/qz_create_profile" && 요청.method === "POST") {
    const { p_user, p_name, p_role } = await 본문읽기(요청);
    if (프로필들.has(p_user)) {
      return 보내기(응답, 400, { code: "P0001", message: "qz:막힘:이미 프로필이 있어 역할을 다시 고를 수 없습니다" });
    }
    프로필들.set(p_user, { display_name: p_name, role: p_role });
    return 보내기(응답, 200, p_role);
  }

  const 조건 = (이름) => (주소.searchParams.get(이름) ?? "").replace(/^eq\./, "");
  const 막힘 = (사유) => 보내기(응답, 400, { code: "P0001", message: `qz:막힘:${사유}` });

  if (경로 === "/rest/v1/rpc/qz_contests_public") {
    const { p_contest } = await 본문읽기(요청);
    const 행들 = [...대회들.values()]
      .filter((대회) => !p_contest || 대회.id === p_contest)
      .map((대회) => ({
        id: 대회.id,
        title: 대회.title,
        starts_at: 대회.starts_at,
        ends_at: 대회.ends_at,
        setter_name: 프로필들.get(대회.setter_id).display_name,
        approved_count: [...문항들.values()].filter((q) => q.contest_id === 대회.id && q.approved).length,
        stage: Date.parse(대회.starts_at) > Date.now() ? "upcoming" : "running",
      }));
    return 보내기(응답, 200, 행들);
  }
  if (경로 === "/rest/v1/rpc/qz_create_contest") {
    const { p_setter, p_title, p_starts, p_ends } = await 본문읽기(요청);
    if (!p_title.trim()) return 막힘("입력을 확인하세요(대회 이름은 1~100자)");
    const id = randomUUID();
    대회들.set(id, { id, setter_id: p_setter, title: p_title.trim(), starts_at: p_starts, ends_at: p_ends, source: "" });
    return 보내기(응답, 200, id);
  }
  if (경로 === "/rest/v1/rpc/qz_save_source") {
    const { p_contest, p_source } = await 본문읽기(요청);
    대회들.get(p_contest).source = p_source;
    return 보내기(응답, 204);
  }
  if (경로 === "/rest/v1/rpc/qz_save_question") {
    const 값 = await 본문읽기(요청);
    if (!값.p_body.trim()) return 막힘("입력을 확인하세요(본문은 1~500자)");
    // p_question이 있으면 그 문항을 고친다(실제 함수처럼 승인은 풀린다).
    const id = 값.p_question ?? randomUUID();
    문항들.set(id, {
      id,
      contest_id: 값.p_contest,
      body: 값.p_body,
      choices: 값.p_choices,
      correct_choice: 값.p_correct,
      approved: false,
      criterion: 값.p_criterion || null,
      evidence: 값.p_evidence || null,
      evidence_source: 값.p_evidence_source || null,
    });
    return 보내기(응답, 200, id);
  }
  if (경로 === "/rest/v1/rpc/qz_set_approval") {
    const { p_question, p_approve } = await 본문읽기(요청);
    const 문항 = 문항들.get(p_question);
    if (p_approve && !문항.evidence_source) return 막힘("문항 1번: 근거의 출처가 비어 있습니다");
    문항.approved = p_approve;
    return 보내기(응답, 204);
  }
  if (경로 === "/rest/v1/rpc/qz_delete_question") {
    const { p_question } = await 본문읽기(요청);
    문항들.delete(p_question);
    return 보내기(응답, 204);
  }
  if (경로 === "/rest/v1/qz_contests" && 요청.method === "GET") {
    const 대회 = 대회들.get(조건("id"));
    return 보내기(응답, 200, 대회 && 대회.setter_id === 조건("setter_id") ? [{ id: 대회.id }] : []);
  }
  if (경로 === "/rest/v1/qz_contest_sources" && 요청.method === "GET") {
    const 대회 = 대회들.get(조건("contest_id"));
    return 보내기(응답, 200, 대회 ? [{ source_text: 대회.source }] : []);
  }
  if (경로 === "/rest/v1/qz_questions" && 요청.method === "GET") {
    return 보내기(응답, 200, [...문항들.values()].filter((q) => q.contest_id === 조건("contest_id")));
  }

  console.error("가짜 Supabase가 모르는 요청:", 요청.method, 경로);
  return 보내기(응답, 404, { message: "not found" });
}).listen(포트, "127.0.0.1", () => console.log(`가짜 Supabase 대기: http://127.0.0.1:${포트}`));
