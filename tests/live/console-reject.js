// 거절 시험 화면(PLAN U7, TEST-PLAN H-01·H-02). 사용자가 배포 앱 화면의 브라우저 콘솔에 붙여 넣어 돌린다.
// 앱이 브라우저에 내려 준 publishable 키로 DB에 직접 요청을 보내, 익명과 로그인한 사용자 모두 거절되는지 본다.
// 키, 토큰, 이메일, 사용자 번호는 화면에 찍지 않는다. 쓰기 요청은 허용되더라도 값이 바뀌지 않게 없는 번호만 쓴다.
(async () => {
  const 영 = "00000000-0000-0000-0000-000000000000";

  // 앱 JS에서 Supabase 주소와 publishable 키를 찾는다.
  const 로그인화면 = await (await fetch("/login", { credentials: "omit" })).text();
  const 파일들 = [...new Set(로그인화면.match(/static\/[^"'\\ ]+?\.js/g) ?? [])];
  const 코드 = (await Promise.all(파일들.map((f) => fetch(`/_next/${f}`).then((r) => r.text())))).join("\n");
  const 주소 = 코드.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0];
  const 키 = 코드.match(/sb_publishable_[A-Za-z0-9_-]{10,}/)?.[0];
  if (!주소 || !키) return console.error("앱 JS에서 Supabase 주소나 publishable 키를 찾지 못했습니다.");

  // 로그인한 사용자의 토큰을 이 브라우저의 쿠키에서 읽는다(화면에 찍지 않는다).
  const 이름 = `sb-${new URL(주소).hostname.split(".")[0]}-auth-token`;
  const 쿠키 = Object.fromEntries(
    document.cookie.split("; ").map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)]),
  );
  let 값 = 쿠키[이름] ?? "";
  for (let i = 0; 쿠키[`${이름}.${i}`]; i++) 값 += 쿠키[`${이름}.${i}`];
  if (!값) return console.error("로그인한 뒤 다시 붙여 넣으세요.");
  const 글 = decodeURIComponent(값);
  const 토큰 = JSON.parse(
    글.startsWith("base64-") ? atob(글.slice(7).replace(/-/g, "+").replace(/_/g, "/")) : 글,
  ).access_token;

  const 보내기 = async (방법, 경로, 본문, 로그인) => {
    const 응답 = await fetch(주소 + 경로, {
      method: 방법,
      headers: { apikey: 키, "Content-Type": "application/json", ...(로그인 && { Authorization: `Bearer ${토큰}` }) },
      body: 본문 && JSON.stringify(본문),
    });
    const 원문 = await 응답.text();
    let 내용 = {};
    try {
      내용 = JSON.parse(원문);
    } catch {}
    return { 상태: 응답.status, 코드: 내용.code ?? "-", 말: 내용.message ?? "-", 원문 };
  };

  // 대조군: 토큰이 살아 있어야 「로그인해도 거절」이 뜻을 가진다.
  const 사용자 = await 보내기("GET", "/auth/v1/user", undefined, true);
  const 역할 = 사용자.상태 === 200 ? JSON.parse(사용자.원문).role : "-";

  const 아닌것 = [];
  const 본보기 = {};
  let 요청수 = 0;
  const 시험 = async (대상, 방법, 경로, 본문) => {
    const 칸 = [];
    for (const 로그인 of [false, true]) {
      const r = await 보내기(방법, 경로, 본문, 로그인);
      요청수 += 1;
      // 익명은 401, 로그인한 사용자는 403이고 둘 다 권한 오류 42501이어야 거절이다.
      const 거절 = r.상태 === (로그인 ? 403 : 401) && r.코드 === "42501";
      if (!거절) 아닌것.push({ 대상, 방법, 누가: 로그인 ? "로그인" : "익명", 상태: r.상태, 코드: r.코드, 말: r.말 });
      else 본보기[로그인 ? "로그인" : "익명"] ??= `${방법} ${대상} → ${r.상태} ${r.원문}`;
      칸.push(`${r.상태} ${r.코드}`);
    }
    return 칸.join(" / ");
  };

  const 테이블들 = {
    qz_profiles: "user_id",
    qz_contests: "id",
    qz_contest_sources: "contest_id",
    qz_questions: "id",
    qz_attempts: "id",
    qz_responses: "attempt_id",
  };
  const 테이블결과 = {};
  for (const [표, 열] of Object.entries(테이블들)) {
    const 한행 = `/rest/v1/${표}?${열}=eq.${영}`;
    테이블결과[표] = {
      읽기: await 시험(표, "GET", `/rest/v1/${표}?select=${열}&limit=1`),
      넣기: await 시험(표, "POST", `/rest/v1/${표}`, { [열]: 영 }),
      고치기: await 시험(표, "PATCH", 한행, { [열]: 영 }),
      지우기: await 시험(표, "DELETE", 한행),
    };
  }

  const 때 = "2000-01-01T00:00:00+09:00";
  const 대회 = { p_setter: 영, p_contest: 영 };
  const 문항 = { p_setter: 영, p_question: 영 };
  const 응시 = { p_player: 영, p_contest: 영 };
  const 시각들 = { p_title: "x", p_starts: 때, p_ends: 때 };
  const 함수들 = {
    qz_create_profile: { p_user: 영, p_name: "x", p_role: "player" },
    qz_time_limit: {},
    qz_trim: { p_text: "x" },
    qz_normalize: { p_text: "x" },
    qz_choices_ok: { p_choices: [] },
    qz_contest_stage: { p_starts: 때, p_ends: 때 },
    qz_approval_violations: { p_contest: 영, p_body: "x", p_choices: [], p_criterion: "x", p_evidence: "x", p_evidence_source: "x" },
    qz_lock_owned_contest: { ...대회, p_before_start: false },
    qz_validate_contest_input: 시각들,
    qz_create_contest: { p_setter: 영, ...시각들, p_source: "" },
    qz_update_contest: { ...대회, ...시각들 },
    qz_delete_contest: 대회,
    qz_save_source: { ...대회, p_source: "x" },
    qz_save_question: { ...대회, p_question: 영, p_body: "x", p_choices: [], p_correct: 1, p_criterion: "x", p_evidence: "x", p_evidence_source: "x" },
    qz_delete_question: 문항,
    qz_set_approval: { ...문항, p_approve: false },
    qz_contests_public: { p_contest: 영 },
    qz_start_attempt: 응시,
    qz_attempt_view: 응시,
    qz_submit_attempt: { p_player: 영, p_attempt: 영, p_answers: [] },
    qz_record_leave: { p_player: 영, p_attempt: 영 },
    qz_my_answers: 응시,
    qz_leaderboard: { p_contest: 영 },
    qz_setter_attempts: 대회,
    rls_auto_enable: {},
  };
  const 함수결과 = {};
  for (const [함수, 인자] of Object.entries(함수들)) {
    함수결과[함수] = { "익명 / 로그인": await 시험(함수, "POST", `/rest/v1/rpc/${함수}`, 인자) };
  }

  const 판 = document.querySelector('[data-testid="build-sha"]')?.textContent ?? "-";
  console.log(`거절 시험 ${new Date().toLocaleString("ko-KR")} · ${location.host} · build-sha ${판}`);
  console.log(`대조군: 같은 토큰으로 GET /auth/v1/user → ${사용자.상태}, DB 역할 ${역할}`);
  console.log("테이블 직접 요청 (칸: 익명 / 로그인)");
  console.table(테이블결과);
  console.log("함수 직접 호출 (POST /rest/v1/rpc/…)");
  console.table(함수결과);
  console.log(`응답 원문 예(익명): ${본보기.익명 ?? "-"}`);
  console.log(`응답 원문 예(로그인): ${본보기.로그인 ?? "-"}`);
  console.log(`요청 ${요청수}개 중 거절 ${요청수 - 아닌것.length}개, 거절이 아닌 것 ${아닌것.length}개`);
  if (아닌것.length) console.table(아닌것);
})();
