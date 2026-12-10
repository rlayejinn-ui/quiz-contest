// 배포 앱이 쓰는 실제 DB에 한 번만 돌리는 확인: 동시 응시 시작, 순위 동점, 남의 응시·재제출 거부(TEST-PLAN H-04, H-05, H-19, B-07).
// 주의: 시작한 대회는 지울 수 없다. 돌릴 때마다 「[시험] 순위·중복 응시」 대회가 1개 남는다. npm 시험에는 넣지 않는다.
// 실행: node tests/evidence-run.mjs stage3-deploy-check node tests/live/rank-and-double-start.mjs
// 키, 이메일, 사용자 번호는 출력하지 않는다.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const 환경 = parseEnv(readFileSync(".env.local", "utf8"));
const 주소 = 환경.NEXT_PUBLIC_SUPABASE_URL;
const 비밀키 = 환경.SUPABASE_SECRET_KEY;
if (!주소 || !비밀키) throw new Error(".env.local에 주소와 secret 키가 있어야 합니다");

let 실패 = 0;
const 확인 = (이름, 조건, 값 = "") => {
  if (!조건) 실패 += 1;
  console.log(`${조건 ? "✓" : "✗"} ${이름}${값 === "" ? "" : ` → ${값}`}`);
};

async function 보내기(메서드, 경로, 본문) {
  const 결과 = await fetch(`${주소}/rest/v1/${경로}`, {
    method: 메서드,
    headers: { apikey: 비밀키, "Content-Type": "application/json" },
    body: 본문 === undefined ? undefined : JSON.stringify(본문),
  });
  const 글 = await 결과.text();
  return { 상태: 결과.status, 본문: 글 === "" ? null : JSON.parse(글), 날짜: 결과.headers.get("date") };
}
const rpc = (함수, 인자) => 보내기("POST", `rpc/${함수}`, 인자);
const 꼭성공 = async (함수, 인자) => {
  const r = await rpc(함수, 인자);
  if (r.상태 >= 300) throw new Error(`${함수} 실패 ${r.상태} ${r.본문?.message}`);
  return r.본문;
};
const 거부 = (이름, r) => 확인(이름, r.상태 >= 400, `${r.상태} ${r.본문?.message ?? ""}`);

const 번호 = {};
for (const 이름 of ["출제자1", "응시자1", "응시자2"]) {
  const r = await 보내기("GET", `qz_profiles?select=user_id&display_name=eq.${encodeURIComponent(이름)}`);
  번호[이름] = r.본문?.[0]?.user_id;
  if (!번호[이름]) throw new Error(`프로필 ${이름}이(가) 없습니다`);
}

// 서버 시각을 기준으로 80초 뒤에 시작해 3시간 열어 둔다.
const 서버시각 = Date.parse((await 보내기("GET", "qz_profiles?select=display_name&limit=1")).날짜);
const 시계차 = 서버시각 - Date.now();
const 시작 = Date.now() + 시계차 + 80_000;
const 자료 = "가람 도서관은 2층 건물이다.\n대출 기간은 14일이다.\n열람실은 아침 9시에 문을 연다.\n책은 한 번에 5권까지 빌릴 수 있다.\n어린이 자료실은 1층에 있다.";
const 문항들 = [
  ["가람 도서관은 몇 층 건물인가?", ["1층", "2층", "3층", "4층"], 2, "가람 도서관은 2층 건물이다."],
  ["대출 기간은 며칠인가?", ["7일", "14일", "10일", "21일"], 2, "대출 기간은 14일이다."],
  ["열람실은 아침 몇 시에 문을 여는가?", ["9시", "8시", "10시", "11시"], 1, "열람실은 아침 9시에 문을 연다."],
  ["책은 한 번에 몇 권까지 빌릴 수 있는가?", ["3권", "4권", "7권", "5권"], 4, "책은 한 번에 5권까지 빌릴 수 있다."],
  ["어린이 자료실은 어디에 있는가?", ["지하", "2층", "1층", "옥상"], 3, "어린이 자료실은 1층에 있다."],
];
const 대회 = await 꼭성공("qz_create_contest", {
  p_setter: 번호.출제자1,
  p_title: "[시험] 순위·중복 응시",
  p_starts: new Date(시작).toISOString(),
  p_ends: new Date(시작 + 3 * 3600_000).toISOString(),
  p_source: 자료,
});
const 문항번호 = [];
for (const [본문, 선택지, 정답, 근거] of 문항들) {
  const q = await 꼭성공("qz_save_question", {
    p_setter: 번호.출제자1, p_contest: 대회, p_question: null, p_body: 본문, p_choices: 선택지,
    p_correct: 정답, p_criterion: "", p_evidence: 근거, p_evidence_source: "가람 도서관 안내문(가상)",
  });
  await 꼭성공("qz_set_approval", { p_setter: 번호.출제자1, p_question: q, p_approve: true });
  문항번호.push(q);
}
console.log(`대회 번호: ${대회}`);

거부("시작 전 응시 시작 거부", await rpc("qz_start_attempt", { p_player: 번호.응시자1, p_contest: 대회 }));
거부("출제자의 자기 대회 응시 거부", await rpc("qz_start_attempt", { p_player: 번호.출제자1, p_contest: 대회 }));

const 남은 = 시작 - (Date.now() + 시계차) + 3000;
console.log(`시작까지 ${Math.ceil(남은 / 1000)}초 기다림`);
await new Promise((r) => setTimeout(r, Math.max(0, 남은)));

// 두 응시자가 각각 10번씩, 모두 20개 요청을 한꺼번에 보낸다.
const 한꺼번에 = (이름) =>
  Array.from({ length: 10 }, () => rpc("qz_start_attempt", { p_player: 번호[이름], p_contest: 대회 }));
const 응답들 = await Promise.all([...한꺼번에("응시자1"), ...한꺼번에("응시자2")]);
const 응시 = {};
for (const [i, 이름] of ["응시자1", "응시자2"].entries()) {
  const 묶음 = 응답들.slice(i * 10, i * 10 + 10);
  const 번호들 = new Set(묶음.map((r) => r.본문?.attempt_id));
  const 새로 = 묶음.filter((r) => r.본문?.resumed === false).length;
  응시[이름] = 묶음[0].본문?.attempt_id;
  확인(`${이름} 동시 10번 시작: 모두 성공`, 묶음.every((r) => r.상태 === 200), 묶음.map((r) => r.상태).join(","));
  확인(`${이름} 동시 10번 시작: 응시 번호 1개, 새로 만든 응답 1개`, 번호들.size === 1 && 새로 === 1, `번호 ${번호들.size}개, 새로 ${새로}개`);
}
const 행수 = await 보내기("GET", `qz_attempts?select=id&contest_id=eq.${대회}`);
확인("DB의 응시 행은 2개", 행수.본문?.length === 2, 행수.본문?.length);

// 두 사람이 같은 4개를 맞히고(5번 문항만 틀림) 동시에 낸다.
const 답 = 문항번호.map((q, i) => ({ question_id: q, choice: i === 4 ? 1 : 문항들[i][2] }));
거부("남의 응시 번호로 제출 거부", await rpc("qz_submit_attempt", { p_player: 번호.응시자1, p_attempt: 응시.응시자2, p_answers: 답 }));
for (const [이름, 값] of [["0", 0], ["5", 5], ["문자열", "2"]]) {
  거부(`선택지 번호 ${이름} 거부`, await rpc("qz_submit_attempt", {
    p_player: 번호.응시자1, p_attempt: 응시.응시자1, p_answers: [{ question_id: 문항번호[0], choice: 값 }],
  }));
}
거부("같은 문항의 답 두 번 거부", await rpc("qz_submit_attempt", {
  p_player: 번호.응시자1, p_attempt: 응시.응시자1,
  p_answers: [{ question_id: 문항번호[0], choice: 1 }, { question_id: 문항번호[0], choice: 2 }],
}));
const 남의이탈 = await rpc("qz_record_leave", { p_player: 번호.응시자1, p_attempt: 응시.응시자2 });
확인("남의 응시에 이탈 기록 안 됨", 남의이탈.상태 >= 400 || 남의이탈.본문 === null, `${남의이탈.상태} ${JSON.stringify(남의이탈.본문)}`);

const 낸것 = await Promise.all(
  ["응시자1", "응시자2"].map((이름) => rpc("qz_submit_attempt", { p_player: 번호[이름], p_attempt: 응시[이름], p_answers: 답 })),
);
확인("두 사람 동시 제출: 정시, 4점", 낸것.every((r) => r.본문?.late === false && r.본문?.score === 4), JSON.stringify(낸것.map((r) => r.본문)));
거부("같은 응시 다시 제출 거부", await rpc("qz_submit_attempt", {
  p_player: 번호.응시자1, p_attempt: 응시.응시자1, p_answers: 문항번호.map((q, i) => ({ question_id: q, choice: 문항들[i][2] })),
}));
const 낸뒤이탈 = await rpc("qz_record_leave", { p_player: 번호.응시자1, p_attempt: 응시.응시자1 });
const 행 = await 보내기("GET", `qz_attempts?select=score,leave_count&id=eq.${응시.응시자1}`);
확인("제출한 응시에는 이탈 기록 안 됨, 점수 그대로", 행.본문?.[0]?.leave_count === 0 && 행.본문?.[0]?.score === 4,
  `응답 ${낸뒤이탈.상태} ${JSON.stringify(낸뒤이탈.본문 ?? null)}, 행 ${JSON.stringify(행.본문?.[0])}`);

const 순위 = await rpc("qz_leaderboard", { p_contest: 대회 });
console.log(`순위표: ${JSON.stringify(순위.본문)}`);
확인("점수와 시간이 같은 두 사람은 모두 1위", 순위.본문?.length === 2 && 순위.본문.every((r) => r.rank === 1),
  순위.본문?.map((r) => `${r.rank}:${r.display_name}:${r.score}점:${r.elapsed}초`).join(" "));

console.log(`\n대회 번호 ${대회}, 응시자1의 응시 번호 ${응시.응시자1}`);
console.log(실패 === 0 ? "모두 통과" : `실패 ${실패}개`);
process.exit(실패 === 0 ? 0 : 1);
