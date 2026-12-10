// 로컬 Postgres(PGlite)에서 마이그레이션 0001, 0003, 0004, 0005, 0006을 적용하고 응시 규칙을 시험한다.
// 필요: npm install --no-save @electric-sql/pglite (package.json에 더하지 않는다). 환경 변수 MIG6으로 마이그레이션 파일을 바꿔 변이 시험을 할 수 있다.
// 운영 DB가 아니라 메모리 안의 임시 DB다. auth.users와 역할(anon 등)은 흉내 낸 것이다.
// 한 트랜잭션 안에서는 now()가 고정되므로, 경계(300초 정각 등)를 정확히 만들 수 있다.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const 저장소 = fileURLToPath(new URL("../..", import.meta.url)).replace(/[\\/]$/, "");
const db = new PGlite();

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key);
`);
for (const 파일 of ["0001_profiles", "0003_contests", "0004_normalize_definer", "0005_normalize_escapes"]) {
  await db.exec(fs.readFileSync(`${저장소}/db/migrations/${파일}.sql`, "utf8"));
}
await db.exec(fs.readFileSync(process.env.MIG6 ?? `${저장소}/db/migrations/0006_attempts.sql`, "utf8"));
console.log("마이그레이션 적용 완료(오류 없음)");

let 통과 = 0;
let 실패 = 0;
function 기록(이름, 맞음, 상세 = "") {
  if (맞음) 통과++;
  else 실패++;
  console.log(`${맞음 ? "통과" : "실패"} | ${이름}${맞음 ? "" : " | " + 상세}`);
}
const 같음 = (이름, 실제, 기대) =>
  기록(이름, JSON.stringify(실제) === JSON.stringify(기대), `실제=${JSON.stringify(실제)} 기대=${JSON.stringify(기대)}`);
const 조회 = async (sql, 인자 = []) => (await db.query(sql, 인자)).rows;
const 값 = async (sql, 인자 = []) => (await 조회(sql, 인자))[0]?.v;
async function 거부(이름, sql, 인자, 패턴) {
  try {
    await db.query(sql, 인자);
    기록(이름, false, "오류가 나지 않음");
  } catch (e) {
    기록(이름, 패턴.test(String(e.message)), `메시지=${e.message}`);
  }
}

// ── 준비 ─────────────────────────────────────────────
async function 사용자(이름, 역할) {
  const id = await 값(`insert into auth.users values (gen_random_uuid()) returning id as v`);
  await db.query(`select qz_create_profile($1, $2, $3)`, [id, 이름, 역할]);
  return id;
}
const 출제A = await 사용자("출제자1", "setter");
const 출제B = await 사용자("출제자2", "setter");
const 응1 = await 사용자("응시자1", "player");
const 응2 = await 사용자("응시자2", "player");
const 응3 = await 사용자("응시자3", "player");

// 대회를 시작 전으로 만들고 문항을 넣어 승인한 뒤, 트리거를 잠깐 끄고 시각을 옮긴다.
async function 대회(문항수 = 5, 시작 = "now() - interval '1 minute'", 종료 = "now() + interval '20 minutes'", 출제자 = 출제A) {
  const 번호 = await 값(
    `select qz_create_contest($1, '[시험] 대회', now() + interval '60 minutes', now() + interval '90 minutes', '자료 문장') as v`,
    [출제자],
  );
  for (let i = 1; i <= 문항수; i++) {
    const q = await 값(
      `select qz_save_question($1, $2, null, $3, array['가','나','다','라'], $4, null, '자료 문장', '시험 자료') as v`,
      [출제자, 번호, `문항 ${i}`, ((i - 1) % 4) + 1],
    );
    await db.query(`select qz_set_approval($1, $2, true)`, [출제자, q]);
  }
  await 시각옮기기(번호, 시작, 종료);
  return 번호;
}
async function 시각옮기기(번호, 시작, 종료) {
  await db.exec(`alter table qz_contests disable trigger qz_contests_guard;
    update qz_contests set starts_at = ${시작}, ends_at = ${종료} where id = '${번호}';
    alter table qz_contests enable trigger qz_contests_guard;`);
}
const 시작하기 = (p, c) => 값(`select qz_start_attempt($1, $2) as v`, [p, c]);
const 보기 = (p, c) => 값(`select qz_attempt_view($1, $2) as v`, [p, c]);
const 제출 = (p, a, 답) => 값(`select qz_submit_attempt($1, $2, $3::jsonb) as v`, [p, a, JSON.stringify(답)]);
const 내답 = (p, c) => 값(`select qz_my_answers($1, $2) as v`, [p, c]);
const 순위 = (c) => 조회(`select rank, display_name, score, elapsed from qz_leaderboard($1)`, [c]);
// 문항 i번의 정답은 ((i-1)%4)+1이다. 응시 화면의 문항들로 답을 만든다.
const 정답들 = (화면) =>
  화면.questions.map((q) => ({ question_id: q.question_id, choice: ((Number(q.body.split(" ")[1]) - 1) % 4) + 1 }));
// 시각을 정한 응시 행을 직접 넣는다(postgres 역할이라 가능. 서버 키로는 못 한다).
async function 응시넣기(c, p, 걸린초, 점수) {
  await db.query(
    `insert into qz_attempts (contest_id, player_id, started_at, submitted_at, score, layout)
     values ($1, $2, now() - interval '1 hour', now() - interval '1 hour' + $3::interval, $4, '[]')`,
    [c, p, `${걸린초} seconds`, 점수],
  );
}

// ── 1. 응시 시작 ─────────────────────────────────────
const 진행 = await 대회();
const 첫 = await 시작하기(응1, 진행);
같음("처음 시작은 resumed=false", 첫.resumed, false);
const 둘 = await 시작하기(응1, 진행);
같음("다시 부르면 같은 응시", [둘.attempt_id === 첫.attempt_id, 둘.resumed], [true, true]);
같음("응시 행은 1개", await 값(`select count(*)::int as v from qz_attempts where contest_id = $1`, [진행]), 1);

await 거부("시작 전 대회", `select qz_start_attempt($1, $2)`, [응1, await 대회(5, "now() + interval '1 second'")], /시작되기 전/);
await 거부("끝난 대회", `select qz_start_attempt($1, $2)`, [응1, await 대회(5, "now() - interval '30 minutes'", "now() - interval '1 second'")], /끝나/);
await 거부("승인 4개", `select qz_start_attempt($1, $2)`, [응1, await 대회(4)], /5개 이상 20개 이하/);
await 거부("승인 21개", `select qz_start_attempt($1, $2)`, [응1, await 대회(21)], /5개 이상 20개 이하/);
const 스무 = await 대회(20);
같음("승인 20개는 시작", (await 시작하기(응1, 스무)).resumed, false);
await 거부("출제자의 자기 대회", `select qz_start_attempt($1, $2)`, [출제A, 진행], /자기 대회/);
await 거부("다른 출제자의 응시", `select qz_start_attempt($1, $2)`, [출제B, 진행], /응시자만/);
await 거부("없는 대회", `select qz_start_attempt($1, gen_random_uuid())`, [응1], /찾을 수 없습니다/);
await 거부("로그인 없음", `select qz_start_attempt(null, $1)`, [진행], /로그인/);

// 경계(B-03): 시작·종료 정각은 허용, 1마이크로초 밖은 거부
await db.transaction(async (t) => {
  const 한 = async (sql, 인자) => (await t.query(sql, 인자)).rows[0]?.v;
  for (const [이름, 시작, 종료, 허용] of [
    ["시작 정각", "now()", "now() + interval '6 minutes'", true],
    ["종료 정각", "now() - interval '6 minutes'", "now()", true],
    ["시작 1us 전", "now() + interval '1 microsecond'", "now() + interval '7 minutes'", false],
    ["종료 1us 뒤", "now() - interval '7 minutes'", "now() - interval '1 microsecond'", false],
  ]) {
    await t.exec(`alter table qz_contests disable trigger qz_contests_guard;
      update qz_contests set starts_at = ${시작}, ends_at = ${종료} where id = '${진행}';
      alter table qz_contests enable trigger qz_contests_guard; savepoint s;`);
    try {
      const r = await 한(`select qz_start_attempt($1, $2) as v`, [응2, 진행]);
      기록(`경계: ${이름}`, 허용, `허용됨 ${JSON.stringify(r)}`);
    } catch (e) {
      기록(`경계: ${이름}`, !허용, e.message);
    }
    await t.exec(`rollback to savepoint s`);
  }
  await t.rollback();
});

// ── 2. 섞기 ─────────────────────────────────────────
const 층 = await 값(`select layout as v from qz_attempts where contest_id = $1`, [스무]);
같음("문항 20개가 모두 한 번씩", new Set(층.map((x) => x.question_id)).size, 20);
기록("선택지 순서가 문항마다 따로 섞임", new Set(층.map((x) => x.order.join(""))).size > 1, JSON.stringify(층.map((x) => x.order.join(""))));
같음("선택지 순서는 1~4의 순열", 층.every((x) => [...x.order].sort().join("") === "1234"), true);
await 시작하기(응2, 스무);
const 층2 = await 값(`select layout as v from qz_attempts where contest_id = $1 and player_id = $2`, [스무, 응2]);
기록("응시자마다 문항 순서가 다름", 층.map((x) => x.question_id).join() !== 층2.map((x) => x.question_id).join());

// ── 3. 응시 화면 ─────────────────────────────────────
const 화면 = await 보기(응1, 진행);
같음("문항 5개", 화면.questions.length, 5);
같음("선택지 4개", 화면.questions.every((q) => q.choices.length === 4), true);
기록("정답이 응답에 없음", !/correct|정답|evidence|criterion/.test(JSON.stringify(화면)), JSON.stringify(화면));
같음("다시 불러도 같은 순서", (await 보기(응1, 진행)).questions, 화면.questions);
같음("마감은 시작 + 5분", new Date(화면.deadline) - new Date(화면.started_at), 300000);
같음("응시하지 않은 사람은 null", await 보기(응3, 진행), null);

// ── 4. 제출 ─────────────────────────────────────────
const 답 = 정답들(화면);
await 거부("남의 응시 제출", `select qz_submit_attempt($1, $2, '[]')`, [응2, 첫.attempt_id], /내 응시/);
for (const [이름, 잘못] of [["0번", 0], ["5번", 5], ["문자열", "1"], ["소수", 1.5]]) {
  await 거부(`선택지 ${이름}`, `select qz_submit_attempt($1, $2, $3::jsonb)`, [응1, 첫.attempt_id, JSON.stringify([{ ...답[0], choice: 잘못 }])], /1~4/);
}
await 거부("같은 문항 두 번", `select qz_submit_attempt($1, $2, $3::jsonb)`, [응1, 첫.attempt_id, JSON.stringify([답[0], 답[0]])], /두 번/);
await 거부("배열이 아님", `select qz_submit_attempt($1, $2, '{}')`, [응1, 첫.attempt_id], /답안/);
await 거부("객체가 아닌 원소", `select qz_submit_attempt($1, $2, '[1]')`, [응1, 첫.attempt_id], /답안/);
같음("거부 뒤에도 미제출", await 값(`select submitted_at as v from qz_attempts where id = $1`, [첫.attempt_id]), null);
// 3개 정답, 1개 오답, 1개 답 없음, 모르는 문항 1개(무시)
const 낸답 = [답[0], 답[1], 답[2], { question_id: 답[3].question_id, choice: (답[3].choice % 4) + 1 }, { question_id: "없는-문항", choice: 1 }];
같음("점수는 맞힌 수", await 제출(응1, 첫.attempt_id, 낸답), { late: false, score: 3 });
await 거부("두 번째 제출", `select qz_submit_attempt($1, $2, '[]')`, [응1, 첫.attempt_id], /이미 냈음/);
같음("응답 행 4개", await 값(`select count(*)::int as v from qz_responses where attempt_id = $1`, [첫.attempt_id]), 4);
같음("제출 뒤 화면에는 문항이 없음", (await 보기(응1, 진행)).questions, []);
같음("제출 뒤 다시 시작해도 같은 응시", (await 시작하기(응1, 진행)).attempt_id, 첫.attempt_id);

// B-01: 300.000초는 정시, 1마이크로초 넘으면 지각
for (const [이름, 간격, 기대] of [
  ["300초 정각은 정시", "5 minutes", { late: false, score: 0 }],
  ["300초+1us는 지각", "5 minutes 0.000001 seconds", { late: true, score: 0 }],
]) {
  await db.transaction(async (t) => {
    const a = (await t.query(
      `insert into qz_attempts (contest_id, player_id, started_at, layout) values ($1, $2, now() - $3::interval, '[]') returning id`,
      [진행, 응3, 간격],
    )).rows[0].id;
    같음(`경계: ${이름}`, (await t.query(`select qz_submit_attempt($1, $2, '[]') as v`, [응3, a])).rows[0].v, 기대);
    await t.rollback();
  });
}

// C1-a~c, C1-d: 늦은 재진입과 제출. 종료·정답 공개 뒤에도 된다
const 늦음 = await 대회();
const 늦응 = await 시작하기(응1, 늦음);
await 시각옮기기(늦음, "now() - interval '2 hours'", "now() - interval '1 hour'");
await db.exec(`alter table qz_attempts disable trigger qz_attempts_guard;
  update qz_attempts set started_at = now() - interval '90 minutes' where id = '${늦응.attempt_id}';
  alter table qz_attempts enable trigger qz_attempts_guard;`);
같음("종료 뒤 기존 응시는 같은 응시", (await 시작하기(응1, 늦음)).attempt_id, 늦응.attempt_id);
await 거부("종료 뒤 새 응시", `select qz_start_attempt($1, $2)`, [응2, 늦음], /끝나/);
const 늦화면 = await 보기(응1, 늦음);
같음("공개 뒤에도 문항이 남음", 늦화면.questions.length, 5);
같음("지각 제출은 0점", await 제출(응1, 늦응.attempt_id, 정답들(늦화면)), { late: true, score: 0 });
같음("지각은 순위표에 없음", await 순위(늦음), []);

// ── 5. 내 답안 ───────────────────────────────────────
const 공개전 = await 내답(응1, 진행);
같음("점수", [공개전.score, 공개전.late, 공개전.revealed], [3, false, false]);
같음("공개 전에는 본문과 정답이 null", 공개전.rows.every((r) => r.body === null && r.correct_text === null), true);
같음("답 없는 문항은 choice_text null", 공개전.rows.filter((r) => r.choice_text === null).length, 1);
같음("제출 전에는 null", await 내답(응2, 스무), null);
같음("응시 안 했으면 null", await 내답(응3, 진행), null);
await 시각옮기기(진행, "now() - interval '1 hour'", "now() - interval '5 minutes' + interval '10 seconds'");
같음("종료+5분 전에는 비공개", (await 내답(응1, 진행)).revealed, false);
await 시각옮기기(진행, "now() - interval '1 hour'", "now() - interval '5 minutes'");
const 공개뒤 = await 내답(응1, 진행);
같음("공개 뒤에는 본문과 정답", [공개뒤.revealed, 공개뒤.rows.every((r) => r.body && r.correct_text)], [true, true]);

// ── 6. 순위표(B-02, B-07) ───────────────────────────
const 경계1 = await 대회();
await 응시넣기(경계1, 응1, "299.999999", 3);
await 응시넣기(경계1, 응2, "300", 3);
await 응시넣기(경계1, 응3, "300.000001", 5);
같음("300초까지만 순위표", await 순위(경계1), [
  { rank: 1, display_name: "응시자1", score: 3, elapsed: 299 },
  { rank: 2, display_name: "응시자2", score: 3, elapsed: 300 },
]);
const 동점 = await 대회();
await 응시넣기(동점, 응2, "100.9", 4);
await 응시넣기(동점, 응1, "100.1", 4);
await 응시넣기(동점, 응3, "50", 2);
같음("같은 점수·초는 같은 순위(1,1,3)", await 순위(동점), [
  { rank: 1, display_name: "응시자1", score: 4, elapsed: 100 },
  { rank: 1, display_name: "응시자2", score: 4, elapsed: 100 },
  { rank: 3, display_name: "응시자3", score: 2, elapsed: 50 },
]);

// ── 7. 이탈 기록 ─────────────────────────────────────
const 이탈 = await 대회();
const 이탈응 = (await 시작하기(응1, 이탈)).attempt_id;
const 기록하기 = (p, a) => 값(`select qz_record_leave($1, $2) as v`, [p, a]);
같음("1씩 는다", [await 기록하기(응1, 이탈응), await 기록하기(응1, 이탈응)], [1, 2]);
await 거부("남의 응시에 기록", `select qz_record_leave($1, $2)`, [응2, 이탈응], /기록할 수 없습니다/);
await 거부("제출한 응시에 기록", `select qz_record_leave($1, $2)`, [응1, 첫.attempt_id], /기록할 수 없습니다/);
같음("화면 값에도 반영", (await 보기(응1, 이탈)).leave_count, 2);

// ── 8. 출제자 응시 목록 ───────────────────────────────
const 목록 = await 조회(`select * from qz_setter_attempts($1, $2)`, [출제A, 이탈]);
같음("열", Object.keys(목록[0]).sort(), ["display_name", "leave_count", "started_at", "status", "submitted_at"]);
같음("응시 중", [목록[0].display_name, 목록[0].status, 목록[0].leave_count], ["응시자1", "in_progress", 2]);
같음("지각 상태", (await 조회(`select status from qz_setter_attempts($1, $2)`, [출제A, 늦음]))[0].status, "late");
같음("정시 상태", (await 조회(`select status from qz_setter_attempts($1, $2)`, [출제A, 진행]))[0].status, "on_time");
await 거부("다른 출제자", `select * from qz_setter_attempts($1, $2)`, [출제B, 이탈], /자기 대회/);
await 거부("응시자", `select * from qz_setter_attempts($1, $2)`, [응1, 이탈], /출제자만/);

// ── 9. 함수를 거치지 않은 변경(트리거, 제약) ──────────
for (const [이름, sql, 패턴] of [
  ["시작 시각 변경", `update qz_attempts set started_at = now() where id = '${이탈응}'`, /바꿀 수 없습니다/],
  ["섞기 변경", `update qz_attempts set layout = '[]' where id = '${이탈응}'`, /바꿀 수 없습니다/],
  ["이탈 횟수 줄이기", `update qz_attempts set leave_count = 0 where id = '${이탈응}'`, /1씩/],
  ["이탈 횟수 2 늘리기", `update qz_attempts set leave_count = leave_count + 2 where id = '${이탈응}'`, /1씩/],
  ["제출한 응시의 점수 변경", `update qz_attempts set score = 5 where id = '${첫.attempt_id}'`, /이미 낸/],
  ["응시 삭제", `delete from qz_attempts where id = '${이탈응}'`, /지울 수 없습니다/],
  ["답 수정", `update qz_responses set choice = 1 where attempt_id = '${첫.attempt_id}'`, /바꾸거나 지울 수 없습니다/],
  ["답 삭제", `delete from qz_responses where attempt_id = '${첫.attempt_id}'`, /바꾸거나 지울 수 없습니다/],
  ["제출 뒤 답 추가", `insert into qz_responses values ('${첫.attempt_id}', (select id from qz_questions where contest_id = '${스무}' limit 1), 1)`, /이미 낸/],
  ["중복 응시 직접 삽입", `insert into qz_attempts (contest_id, player_id, layout) values ('${이탈}', '${응1}', '[]')`, /qz_attempts_once_uq/],
  ["출제자 응시 직접 삽입", `insert into qz_attempts (contest_id, player_id, layout) values ('${이탈}', '${출제A}', '[]')`, /자기 대회/],
]) {
  await 거부(`직접: ${이름}`, sql, [], 패턴);
}

// ── 10. 권한과 RLS ───────────────────────────────────
for (const 표 of ["qz_attempts", "qz_responses"]) {
  const r = (await 조회(
    `select relrowsecurity, relforcerowsecurity, (select count(*)::int from pg_policies where tablename = $1) as 정책 from pg_class where relname = $1`,
    [표],
  ))[0];
  같음(`${표} RLS 켬·강제·정책 0`, [r.relrowsecurity, r.relforcerowsecurity, r.정책], [true, true, 0]);
  for (const 역할 of ["anon", "authenticated", "service_role"]) {
    const 권한 = [];
    for (const p of ["select", "insert", "update", "delete"]) {
      if (await 값(`select has_table_privilege($1, $2, $3) as v`, [역할, `public.${표}`, p])) 권한.push(p);
    }
    같음(`${표} ${역할} 권한`, 권한, 역할 === "service_role" && 표 === "qz_attempts" ? ["select"] : []);
  }
}
const 열린함수 = await 조회(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
같음("anon·authenticated가 부를 수 있는 함수 없음", 열린함수, []);
const 서버함수 = ["qz_start_attempt", "qz_attempt_view", "qz_submit_attempt", "qz_record_leave", "qz_my_answers", "qz_leaderboard", "qz_setter_attempts"];
const 부를수있음 = await 조회(`select proname from pg_proc where proname = any($1) and has_function_privilege('service_role', oid, 'execute') order by 1`, [서버함수]);
같음("service_role은 응시 함수 7개를 부른다", 부를수있음.length, 7);

console.log(`\n통과 ${통과}, 실패 ${실패}`);
process.exit(실패 === 0 ? 0 : 1);
