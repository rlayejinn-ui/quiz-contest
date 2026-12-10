// 4단계 허점 점검에서 실제 DB에 보내는 요청(TEST-PLAN H-06, H-12, H-13).
//   시작뒤 <대회 번호>: 시작한 시험 대회를 고치려는 함수 호출과 secret 키의 테이블 직접 쓰기가 모두 거부되는지 본다.
//   만들기: HTML 문자열을 넣은 시작 전 시험 대회 「[시험] 권한 확인 …」을 만든다(권한·표시 시험용).
//   상태: 그 대회의 제목, 자료, 문항을 읽는다(남의 요청이 바꾼 것이 없는지 대조).
//   지우기: 「[시험] 권한 확인」으로 시작하는 대회를 모두 지운다.
// 실행: node tests/evidence-run.mjs stage4-db node tests/live/hole-check.mjs <동작>. 마감 뒤에는 돌리지 않는다.
// 키, 이메일, 사용자 번호는 출력하지 않는다.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const 환경 = parseEnv(readFileSync(".env.local", "utf8"));
const 접두 = "[시험] 권한 확인";

async function 보내기(메서드, 경로, 본문) {
  const 응답 = await fetch(`${환경.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${경로}`, {
    method: 메서드,
    headers: { apikey: 환경.SUPABASE_SECRET_KEY, "Content-Type": "application/json" },
    body: 본문 === undefined ? undefined : JSON.stringify(본문),
  });
  const 글 = await 응답.text();
  return { 상태: 응답.status, 본문: 글 ? JSON.parse(글) : null };
}
const 꼭성공 = async (경로, 본문) => {
  const r = await 보내기(본문 ? "POST" : "GET", 경로, 본문);
  if (r.상태 >= 300) throw new Error(`${경로} 실패 ${r.상태} ${r.본문?.message ?? ""}`);
  return r.본문;
};

const 사람 = async (이름) => (await 꼭성공(`qz_profiles?select=user_id&display_name=eq.${encodeURIComponent(이름)}`))[0].user_id;
const 출제자 = await 사람("출제자1");
const 시험대회들 = () => 꼭성공(`qz_contests?select=id,title,setter_id&title=like.${encodeURIComponent(접두)}*`);
const [동작, 대상] = process.argv.slice(2);

if (동작 === "시작뒤") {
  const [대회] = await 꼭성공(`qz_contests?select=id,title,starts_at,ends_at&id=eq.${대상}`);
  if (!대회.title.startsWith("[시험]") || Date.parse(대회.starts_at) > Date.now()) throw new Error("시작한 시험 대회만 넣으세요");
  const 문항들 = await 꼭성공(`qz_questions?select=id,body,choices,correct_choice,approved&contest_id=eq.${대상}&order=id`);
  const q = 문항들[0];
  const 문항인자 = { p_setter: 출제자, p_contest: 대상, p_body: "바꾸기 시도", p_choices: ["1", "2", "3", "4"], p_correct: 1,
    p_criterion: "", p_evidence: "", p_evidence_source: "" };
  const 요청들 = [
    ["POST", "rpc/qz_update_contest", { p_setter: 출제자, p_contest: 대상, p_title: "[시험] 바꾸기 시도", p_starts: 대회.starts_at, p_ends: 대회.ends_at }],
    ["POST", "rpc/qz_delete_contest", { p_setter: 출제자, p_contest: 대상 }],
    ["POST", "rpc/qz_save_source", { p_setter: 출제자, p_contest: 대상, p_source: "바꾸기 시도" }],
    ["POST", "rpc/qz_save_question", { ...문항인자, p_question: null }],
    ["POST", "rpc/qz_save_question", { ...문항인자, p_question: q.id }],
    ["POST", "rpc/qz_delete_question", { p_setter: 출제자, p_question: q.id }],
    ["POST", "rpc/qz_set_approval", { p_setter: 출제자, p_question: q.id, p_approve: false }],
    ["PATCH", `qz_contests?id=eq.${대상}`, { title: "[시험] 바꾸기 시도" }],
    ["PATCH", `qz_questions?id=eq.${q.id}`, { correct_choice: 1 }],
    ["DELETE", `qz_questions?id=eq.${q.id}`],
    ["PATCH", `qz_attempts?contest_id=eq.${대상}`, { score: 20 }],
  ];
  let 안막힘 = 0;
  for (const [메서드, 경로, 본문] of 요청들) {
    const r = await 보내기(메서드, 경로, 본문);
    // 404는 함수나 주소를 잘못 부른 것이라 거부로 치지 않는다.
    const 거부됨 = r.상태 >= 400 && r.상태 !== 404;
    if (!거부됨) 안막힘 += 1;
    console.log(`${거부됨 ? "✓ 거부" : "✗ 거부 아님"} ${메서드} ${경로.split("?")[0]} → ${r.상태} ${r.본문?.message ?? ""}`);
  }
  const 뒤 = await 꼭성공(`qz_questions?select=id,body,choices,correct_choice,approved&contest_id=eq.${대상}&order=id`);
  const 그대로 = JSON.stringify(뒤) === JSON.stringify(문항들);
  console.log(`문항 ${뒤.length}개, 시도 전과 같음: ${그대로}`);
  process.exitCode = 안막힘 === 0 && 그대로 ? 0 : 1;
} else if (동작 === "만들기") {
  if ((await 시험대회들()).length) throw new Error("남은 시험 대회가 있습니다. 먼저 지우기를 돌리세요");
  const 시작 = Date.now() + 3 * 24 * 3600_000;
  const 대회 = await 꼭성공("rpc/qz_create_contest", {
    p_setter: 출제자,
    p_title: `${접두} <img src=x onerror=alert(1)>`,
    p_starts: new Date(시작).toISOString(),
    p_ends: new Date(시작 + 3600_000).toISOString(),
    p_source: "<script>alert(1)</script> 가람 도서관은 2층 건물이다.",
  });
  const 문항 = await 꼭성공("rpc/qz_save_question", {
    p_setter: 출제자, p_contest: 대회, p_question: null,
    p_body: "<b>가람 도서관</b>은 몇 층인가? <script>alert(2)</script>",
    p_choices: ["<i>1층</i>", "2층", "3층", "4층"], p_correct: 2,
    p_criterion: "", p_evidence: "가람 도서관은 2층 건물이다.", p_evidence_source: "가상 안내문",
  });
  console.log(`대회 ${대회}\n문항 ${문항}`);
} else if (동작 === "상태") {
  for (const 대회 of await 시험대회들()) {
    const [자료] = await 꼭성공(`qz_contest_sources?select=source_text&contest_id=eq.${대회.id}`);
    const 문항들 = await 꼭성공(`qz_questions?select=body,approved,evidence_source&contest_id=eq.${대회.id}&order=body`);
    console.log(JSON.stringify({ 번호: 대회.id, 제목: 대회.title, 출제자1_것: 대회.setter_id === 출제자, 자료: 자료?.source_text, 문항들 }));
  }
  console.log(`「${접두}」 대회 수: ${(await 시험대회들()).length}`);
} else if (동작 === "지우기") {
  const 목록 = await 시험대회들();
  for (const 대회 of 목록) await 꼭성공("rpc/qz_delete_contest", { p_setter: 대회.setter_id, p_contest: 대회.id });
  console.log(`지운 시험 대회 ${목록.length}개, 남은 것 ${(await 시험대회들()).length}개`);
} else {
  throw new Error("사용법: 시작뒤 <대회 번호> | 만들기 | 상태 | 지우기");
}
