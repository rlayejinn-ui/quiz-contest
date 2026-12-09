// 로컬 Postgres(PGlite)에서 마이그레이션 0001과 0003을 적용하고 규칙을 시험한다.
// 필요: npm install --no-save @electric-sql/pglite (package.json에 더하지 않는다). 환경 변수 MIG3로 마이그레이션 파일을 바꿔 변이 시험을 할 수 있다.
// 운영 DB가 아니라 메모리 안의 임시 DB다. auth.users와 역할(anon 등)은 흉내 낸 것이다.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { 정규화 } from "../../src/lib/normalize.ts";

const 저장소 = fileURLToPath(new URL("../..", import.meta.url)).replace(/[\/]$/, "");
const db = new PGlite();

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key);
`);
await db.exec(fs.readFileSync(`${저장소}/db/migrations/0001_profiles.sql`, "utf8"));
await db.exec(fs.readFileSync(process.env.MIG3 ?? `${저장소}/db/migrations/0003_contests.sql`, "utf8"));
console.log("마이그레이션 0001, 0003 적용 완료(오류 없음)");

let 통과 = 0;
let 실패 = 0;
function 기록(이름, 맞음, 상세 = "") {
  if (맞음) 통과++;
  else 실패++;
  console.log(`${맞음 ? "통과" : "실패"} | ${이름}${맞음 ? "" : " | " + 상세}`);
}
async function 조회(sql, 인자 = []) {
  return (await db.query(sql, 인자)).rows;
}
async function 오류확인(이름, sql, 인자, 패턴) {
  try {
    await db.query(sql, 인자);
    기록(이름, false, "오류가 나지 않음");
  } catch (e) {
    const 메시지 = String(e.message);
    기록(이름, 패턴.test(메시지), `메시지=${메시지}`);
  }
}
async function 성공확인(이름, sql, 인자 = []) {
  try {
    const 행 = await db.query(sql, 인자);
    기록(이름, true);
    return 행.rows;
  } catch (e) {
    기록(이름, false, `오류=${e.message}`);
    return null;
  }
}

// 사용자 준비
const 출제자A = (await 조회(`insert into auth.users values (gen_random_uuid()) returning id`))[0].id;
const 출제자B = (await 조회(`insert into auth.users values (gen_random_uuid()) returning id`))[0].id;
const 응시자 = (await 조회(`insert into auth.users values (gen_random_uuid()) returning id`))[0].id;
await 조회(`select qz_create_profile($1, '출제자1', 'setter')`, [출제자A]);
await 조회(`select qz_create_profile($1, '출제자2', 'setter')`, [출제자B]);
await 조회(`select qz_create_profile($1, '응시자1', 'player')`, [응시자]);

const 분 = (n) => `now() + interval '${n} minutes'`;
async function 대회만들기(setter = 출제자A, 제목 = '[시험] 대회', 시작분 = 60, 길이분 = 30, 자료 = '') {
  const 행 = await 조회(
    `select qz_create_contest($1, $2, ${분(시작분)}, ${분(시작분 + 길이분)}, $3) as id`,
    [setter, 제목, 자료],
  );
  return 행[0].id;
}
const 자료글 = "서울은 대한민국의 수도이다.\n한강은 서울을 가로질러 흐른다.   부산은 항구 도시이다.";
async function 문항저장(setter, 대회, 옵션 = {}) {
  const o = {
    질문: undefined,
    본문: '대한민국의 수도는 어디인가?',
    선택지: ['서울', '부산', '대구', '광주'],
    정답: 1,
    기준: null,
    근거: '서울은 대한민국의 수도이다.',
    출처: '시험 자료 1문단',
    ...옵션,
  };
  const 행 = await 조회(`select qz_save_question($1,$2,$3,$4,$5,$6,$7,$8,$9) as id`, [
    setter, 대회, o.질문 ?? null, o.본문, o.선택지, o.정답, o.기준, o.근거, o.출처,
  ]);
  return 행[0].id;
}

// ── 1. 정규화 같은 결과 ─────────────────────────────────────
const 정규화표본 = [
  "  앞뒤 공백  ", "연속   공백\n줄바꿈\t탭", "\u00a0NBSP\u00a0앞뒤", "전각\u3000공백", "\u2003엠공백\u2009얇은",
  "\ufeffBOM 앞", "줄\u2028구분\u2029문단", "\u200b제로폭은 공백 아님\u200b", "\u180e몽골", "\u0085NEL", "", "   ",
  "\v수직\f폼", "a\u1680b", "\u202f\u205f끝", "한글   과    english", "\u2007숫자공백\u2007",
];
for (const 표본 of 정규화표본) {
  const 에스큐엘 = (await 조회(`select qz_normalize($1) as v`, [표본]))[0].v;
  const 자바 = 정규화(표본);
  기록(`정규화 일치 ${JSON.stringify(표본)}`, 에스큐엘 === 자바, `SQL=${JSON.stringify(에스큐엘)} TS=${JSON.stringify(자바)}`);
}

// ── 2. 대회 개최 규칙 ───────────────────────────────────────
const 대회 = await 대회만들기();
기록("대회 개최 성공(uuid 반환)", typeof 대회 === "string" && 대회.length === 36);
const 자료행 = await 조회(`select source_text from qz_contest_sources where contest_id = $1`, [대회]);
기록("대회와 함께 빈 자료 행이 만들어짐", 자료행.length === 1 && 자료행[0].source_text === "");

for (const [이름, 시작, 종료, 패턴] of [
  ["길이 5분 59초 거부", `now() + interval '60 minutes'`, `now() + interval '65 minutes 59 seconds'`, /6분 이상/],
  ["길이 24시간 + 1초 거부", `now() + interval '60 minutes'`, `now() + interval '60 minutes' + interval '24 hours 1 second'`, /24시간 이하/],
  ["과거 시작 거부", `now() - interval '5 seconds'`, `now() + interval '30 minutes'`, /지금보다 뒤/],
  ["종료가 시작보다 앞 거부", `now() + interval '60 minutes'`, `now() + interval '50 minutes'`, /종료 시각은 시작 시각보다 뒤/],
]) {
  await 오류확인(이름, `select qz_create_contest($1, '제목', ${시작}, ${종료}, '')`, [출제자A], 패턴);
}
await 성공확인("길이 정확히 6분 허용", `select qz_create_contest($1, '6분', ${분(60)}, ${분(66)}, '')`, [출제자A]);
await 성공확인("길이 정확히 24시간 허용", `select qz_create_contest($1, '24시간', ${분(60)}, ${분(60)} + interval '24 hours', '')`, [출제자A]);
await 오류확인("빈 제목 거부", `select qz_create_contest($1, '   ', ${분(60)}, ${분(90)}, '')`, [출제자A], /대회 이름은 1~100자/);
await 오류확인("제목 101자 거부", `select qz_create_contest($1, $2, ${분(60)}, ${분(90)}, '')`, [출제자A, "가".repeat(101)], /대회 이름은 1~100자/);
await 성공확인("제목 100자 허용", `select qz_create_contest($1, $2, ${분(60)}, ${분(90)}, '')`, [출제자A, "가".repeat(100)]);
await 오류확인("시각 null 거부", `select qz_create_contest($1, '제목', null, ${분(90)}, '')`, [출제자A], /시작 시각, 종료 시각/);
await 오류확인("응시자의 개최 거부", `select qz_create_contest($1, '제목', ${분(60)}, ${분(90)}, '')`, [응시자], /출제자만 대회를 열 수 있습니다/);
await 오류확인("사용자 번호 null 거부", `select qz_create_contest(null, '제목', ${분(60)}, ${분(90)}, '')`, [], /로그인이 필요/);
await 오류확인("없는 사용자 거부", `select qz_create_contest(gen_random_uuid(), '제목', ${분(60)}, ${분(90)}, '')`, [], /출제자만/);
await 오류확인("자료 20001자 거부", `select qz_create_contest($1, '제목', ${분(60)}, ${분(90)}, $2)`, [출제자A, "가".repeat(20001)], /20000자 이하/);
await 성공확인("자료 20000자 허용", `select qz_create_contest($1, '제목', ${분(60)}, ${분(90)}, $2)`, [출제자A, "가".repeat(20000)]);
// 제목 앞뒤 공백(전각 포함)을 자른다
const 공백제목 = await 조회(`select qz_create_contest($1, $2, ${분(60)}, ${분(90)}, '') as id`, [출제자A, "\u3000 앞뒤공백 \u3000"]);
기록("제목 앞뒤 공백을 자름", (await 조회(`select title from qz_contests where id=$1`, [공백제목[0].id]))[0].title === "앞뒤공백");

// ── 3. 직접 쓰기(함수를 거치지 않음) ─────────────────────────────
await 오류확인("과거 시작 직접 삽입 거부(트리거)", `insert into qz_contests (setter_id,title,starts_at,ends_at) values ($1,'x',now() - interval '1 minute', now() + interval '10 minutes')`, [출제자A], /시작 시각은 지금보다 뒤/);
await 오류확인("길이 5분 직접 삽입 거부(제약)", `insert into qz_contests (setter_id,title,starts_at,ends_at) values ($1,'x',${분(60)}, ${분(65)})`, [출제자A], /qz_contests_length_chk/);
await 오류확인("프로필 없는 출제자 직접 삽입 거부(외래 키)", `insert into qz_contests (setter_id,title,starts_at,ends_at) values (gen_random_uuid(),'x',${분(60)}, ${분(90)})`, [], /foreign key|qz_contests_setter_id_fkey/);
await 오류확인("대회 번호 변경 거부", `update qz_contests set id = gen_random_uuid() where id = $1`, [대회], /번호, 출제자, 만든 시각/);
await 오류확인("출제자 변경 거부", `update qz_contests set setter_id = $2 where id = $1`, [대회, 출제자B], /번호, 출제자, 만든 시각/);
await 오류확인("시작 시각을 과거로 수정 거부", `update qz_contests set starts_at = now() - interval '1 minute' where id = $1`, [대회], /시작 시각은 지금보다 뒤/);

// ── 4. 자료와 문항 ─────────────────────────────────────────
await 성공확인("자료 저장", `select qz_save_source($1,$2,$3)`, [출제자A, 대회, 자료글]);
await 오류확인("남의 자료 저장 거부", `select qz_save_source($1,$2,'x')`, [출제자B, 대회], /자기 대회만/);
await 오류확인("응시자의 자료 저장 거부", `select qz_save_source($1,$2,'x')`, [응시자, 대회], /출제자만 할 수 있습니다/);
await 오류확인("없는 대회 거부", `select qz_save_source($1,gen_random_uuid(),'x')`, [출제자A], /대회를 찾을 수 없습니다/);
await 오류확인("자료 20001자 저장 거부", `select qz_save_source($1,$2,$3)`, [출제자A, 대회, "가".repeat(20001)], /20000자 이하/);
기록("거부된 자료 저장이 값을 바꾸지 않음", (await 조회(`select source_text from qz_contest_sources where contest_id=$1`, [대회]))[0].source_text === 자료글);

const 문항1 = await 문항저장(출제자A, 대회);
기록("문항 저장(초안)", (await 조회(`select approved from qz_questions where id=$1`, [문항1]))[0].approved === false);
await 오류확인("남의 대회에 문항 저장 거부", `select qz_save_question($1,$2,null,'본문',array['a','b','c','d'],1,null,null,null)`, [출제자B, 대회], /자기 대회만/);
await 오류확인("응시자의 문항 저장 거부", `select qz_save_question($1,$2,null,'본문',array['a','b','c','d'],1,null,null,null)`, [응시자, 대회], /출제자만 할 수 있습니다/);
for (const [이름, 인자, 패턴] of [
  ["본문 비움", [`'  '`, `array['a','b','c','d']`, 1], /본문은 1~500자/],
  ["선택지 3개", [`'본문'`, `array['a','b','c']`, 1], /선택지는 4개/],
  ["선택지 5개", [`'본문'`, `array['a','b','c','d','e']`, 1], /선택지는 4개/],
  ["선택지 공백만", [`'본문'`, `array['a',' ','c','d']`, 1], /선택지 2번/],
  ["정답 0", [`'본문'`, `array['a','b','c','d']`, 0], /정답 번호는 1~4/],
  ["정답 5", [`'본문'`, `array['a','b','c','d']`, 5], /정답 번호는 1~4/],
  ["본문 501자", [`'${"가".repeat(501)}'`, `array['a','b','c','d']`, 1], /본문은 1~500자/],
  ["선택지 201자", [`'본문'`, `array['a','${"가".repeat(201)}','c','d']`, 1], /선택지 2번/],
]) {
  await 오류확인(`문항 저장 거부: ${이름}`, `select qz_save_question($1,$2,null,${인자[0]},${인자[1]},${인자[2]},null,null,null)`, [출제자A, 대회], 패턴);
}
await 성공확인("본문 500자 허용", `select qz_save_question($1,$2,null,$3,array['a','b','c','d'],1,null,null,null)`, [출제자A, 대회, "가".repeat(500)]);
await 성공확인("선택지 200자 허용", `select qz_save_question($1,$2,null,'본문',array['a',$3,'c','d'],1,null,null,null)`, [출제자A, 대회, "가".repeat(200)]);
await 오류확인("판단 기준 301자 거부", `select qz_save_question($1,$2,null,'본문',array['a','b','c','d'],1,$3,null,null)`, [출제자A, 대회, "가".repeat(301)], /판단 기준은 300자/);
await 오류확인("근거 1001자 거부", `select qz_save_question($1,$2,null,'본문',array['a','b','c','d'],1,null,$3,null)`, [출제자A, 대회, "가".repeat(1001)], /근거 문장은 1000자/);
await 오류확인("출처 301자 거부", `select qz_save_question($1,$2,null,'본문',array['a','b','c','d'],1,null,null,$3)`, [출제자A, 대회, "가".repeat(301)], /근거의 출처는 300자/);
const 빈값 = await 문항저장(출제자A, 대회, { 기준: '   ', 근거: '', 출처: '\n' });
const 빈값행 = (await 조회(`select criterion, evidence, evidence_source from qz_questions where id=$1`, [빈값]))[0];
기록("공백만인 기준, 근거, 출처는 null로 저장", 빈값행.criterion === null && 빈값행.evidence === null && 빈값행.evidence_source === null);
await 조회(`select qz_delete_question($1,$2)`, [출제자A, 빈값]);

// ── 5. 승인 규칙 4가지 ──────────────────────────────────────
async function 승인시도(질문, setter = 출제자A) {
  return 조회(`select qz_set_approval($1,$2,true)`, [setter, 질문]);
}
await 오류확인("남의 승인 거부", `select qz_set_approval($1,$2,true)`, [출제자B, 문항1], /자기 대회만/);
await 오류확인("응시자의 승인 거부", `select qz_set_approval($1,$2,true)`, [응시자, 문항1], /출제자만 할 수 있습니다/);
await 오류확인("없는 문항 승인 거부", `select qz_set_approval($1,gen_random_uuid(),true)`, [출제자A], /찾을 수 없습니다/);
await 성공확인("조건을 모두 지킨 초안 승인", `select qz_set_approval($1,$2,true)`, [출제자A, 문항1]);
기록("승인됨", (await 조회(`select approved from qz_questions where id=$1`, [문항1]))[0].approved === true);
await 성공확인("승인 취소", `select qz_set_approval($1,$2,false)`, [출제자A, 문항1]);
기록("승인 취소됨", (await 조회(`select approved from qz_questions where id=$1`, [문항1]))[0].approved === false);

const 어긴것들 = [
  ["(a) 최상급 + 기준 없음", { 본문: '가장 큰 도시는?', 기준: null }, /문항 \d+번: 최상급 표현이 있어 판단 기준이 필요합니다/],
  ["(a') 최상급 + 기준 공백만", { 본문: '가장 큰 도시는?', 기준: '   ' }, /최상급 표현이 있어 판단 기준이 필요합니다/],
  ["(b) 근거 문장이 자료에 없음", { 근거: '서울은 대한민국의 수도입니다.' }, /근거 문장이 자료에 없습니다/],
  ["(b') 근거 문장 비어 있음", { 근거: '' }, /근거 문장이 비어 있습니다/],
  ["(c) 출처 비어 있음", { 출처: '  ' }, /근거의 출처가 비어 있습니다/],
  ["(d) 선택지 2개가 같음", { 선택지: ['서울', '부산', '부산', '광주'] }, /선택지 4개가 서로 달라야 합니다/],
  ["(d') 선택지가 공백만 다름", { 선택지: ['서울', '부  산', ' 부 산 ', '광주'] }, /선택지 4개가 서로 달라야 합니다/],
];
for (const [이름, 옵션, 패턴] of 어긴것들) {
  const id = await 문항저장(출제자A, 대회, 옵션);
  await 오류확인(`승인 막힘 ${이름}`, `select qz_set_approval($1,$2,true)`, [출제자A, id], 패턴);
  기록(`  └ 막힌 뒤에도 초안 ${이름}`, (await 조회(`select approved from qz_questions where id=$1`, [id]))[0].approved === false);
}
for (const 표현 of ['가장', '최초', '최고', '제일', '최대', '최소']) {
  const 본문에 = await 문항저장(출제자A, 대회, { 본문: `${표현} 오래된 도시는?`, 기준: null });
  await 오류확인(`최상급 「${표현}」(본문) 기준 없으면 막힘`, `select qz_set_approval($1,$2,true)`, [출제자A, 본문에], /판단 기준이 필요/);
  const 선택지에 = await 문항저장(출제자A, 대회, { 선택지: ['서울', `${표현} 큰 곳`, '대구', '광주'], 기준: null });
  await 오류확인(`최상급 「${표현}」(선택지) 기준 없으면 막힘`, `select qz_set_approval($1,$2,true)`, [출제자A, 선택지에], /판단 기준이 필요/);
  const 기준있음 = await 문항저장(출제자A, 대회, { 본문: `${표현} 오래된 도시는?`, 기준: '2020년 인구 기준' });
  await 성공확인(`최상급 「${표현}」 + 판단 기준 있으면 승인`, `select qz_set_approval($1,$2,true)`, [출제자A, 기준있음]);
}
// 여러 조건을 한꺼번에 어기면 모두 알려 주고, 문항 순서 번호를 쓴다
const 여럿 = await 문항저장(출제자A, 대회, { 본문: '가장 큰 도시는?', 기준: null, 근거: '없는 글', 출처: '' });
try {
  await 승인시도(여럿);
  기록("여러 조건 위반 메시지", false, "오류 없음");
} catch (e) {
  기록("여러 조건 위반 메시지(번호와 4개 중 3개 사유)", /문항 \d+번: 최상급.*근거 문장이 자료에 없습니다.*근거의 출처가 비어 있습니다/.test(e.message) && !e.message.includes("큰 도시"), e.message);
}
// 공백과 줄바꿈만 다른 근거는 통과
const 공백근거 = await 문항저장(출제자A, 대회, { 근거: '한강은   서울을\n가로질러 흐른다.' });
await 성공확인("근거 문장의 공백·줄바꿈만 달라도 승인", `select qz_set_approval($1,$2,true)`, [출제자A, 공백근거]);
const 한글자 = await 문항저장(출제자A, 대회, { 근거: '한강은 서울을 가로질러 흐릅니다.' });
await 오류확인("근거를 한 글자만 바꾸면 막힘", `select qz_set_approval($1,$2,true)`, [출제자A, 한글자], /근거 문장이 자료에 없습니다/);
const 전각 = await 문항저장(출제자A, 대회, { 근거: '서울은\u3000대한민국의\u00a0수도이다.' });
await 성공확인("전각·NBSP 공백이 달라도 승인(정규화)", `select qz_set_approval($1,$2,true)`, [출제자A, 전각]);

// 승인한 문항을 고치면 초안으로 돌아간다
await 성공확인("승인 문항 재승인", `select qz_set_approval($1,$2,true)`, [출제자A, 문항1]);
await 조회(`select qz_save_question($1,$2,$3,'고친 본문?',array['서울','부산','대구','광주'],1,null,'서울은 대한민국의 수도이다.','출처')`, [출제자A, 대회, 문항1]);
기록("승인한 문항을 고치면 초안이 됨", (await 조회(`select approved from qz_questions where id=$1`, [문항1]))[0].approved === false);
await 오류확인("다른 대회 문항을 고치려 하면 거부", `select qz_save_question($1,$2,$3,'본문',array['a','b','c','d'],1,null,null,null)`, [출제자A, await 대회만들기(), 문항1], /문항을 찾을 수 없습니다/);

// ── 6. 직접 쓰기로 승인 규칙 우회(트리거) ──────────────────────────
await 오류확인("승인 상태로 직접 삽입 거부", `insert into qz_questions (contest_id,body,choices,correct_choice,approved,evidence,evidence_source) values ($1,'본문',array['a','b','c','d'],1,true,'서울은 대한민국의 수도이다.','출처')`, [대회], /새 문항은 초안으로만/);
const 위반초안 = await 문항저장(출제자A, 대회, { 근거: '자료에 없는 문장' });
await 오류확인("위반 문항을 직접 승인으로 갱신 거부", `update qz_questions set approved = true where id = $1`, [위반초안], /근거 문장이 자료에 없습니다/);
const 승인문항 = await 문항저장(출제자A, 대회);
await 조회(`select qz_set_approval($1,$2,true)`, [출제자A, 승인문항]);
await 오류확인("승인된 문항의 본문을 직접 바꿔 위반시키면 거부(선택지를 같게)", `update qz_questions set choices = array['a','a','b','c'] where id = $1`, [승인문항], /선택지 4개가 서로 달라야/);
await 오류확인("승인된 문항의 근거를 직접 지우면 거부", `update qz_questions set evidence = null where id = $1`, [승인문항], /근거 문장이 비어 있습니다/);
await 오류확인("문항의 대회 변경 거부", `update qz_questions set contest_id = $2 where id = $1`, [승인문항, await 대회만들기()], /번호와 대회는 바꿀 수 없습니다/);
// 자료를 바꿔 승인 문항의 근거가 사라지는 경우
await 오류확인("승인 문항의 근거가 사라지는 자료 저장 거부", `select qz_save_source($1,$2,'전혀 다른 자료')`, [출제자A, 대회], /승인한 문항의 근거 문장이 새 자료에 없습니다/);
await 오류확인("자료를 직접 비우는 갱신 거부", `update qz_contest_sources set source_text = '' where contest_id = $1`, [대회], /승인한 문항의 근거 문장이 새 자료에 없습니다/);
await 오류확인("자료 행 직접 삭제 거부", `delete from qz_contest_sources where contest_id = $1`, [대회], /자료는 지울 수 없습니다/);
await 성공확인("근거가 그대로 있는 자료는 저장됨", `select qz_save_source($1,$2,$3)`, [출제자A, 대회, 자료글 + "\n덧붙인 문장."]);

// ── 7. 대회 목록 ───────────────────────────────────────────
const 목록 = await 조회(`select * from qz_contests_public()`);
기록("목록 열 이름", JSON.stringify(Object.keys(목록[0])) === JSON.stringify(["id", "title", "starts_at", "ends_at", "setter_name", "approved_count", "stage"]), Object.keys(목록[0]).join(","));
기록("목록에 이메일·사용자 번호·자료·정답 열이 없음", !Object.keys(목록[0]).some((k) => /email|user|setter_id|source|correct|answer/.test(k)));
const 머리 = await 조회(`select * from qz_contests_public($1)`, [대회]);
기록("대회 한 행 조회", 머리.length === 1 && 머리[0].setter_name === "출제자1" && 머리[0].stage === "upcoming" && 머리[0].approved_count >= 1, JSON.stringify(머리));
기록("정렬: 시작 시각이 늦은 순", 목록.every((행, i) => i === 0 || 목록[i - 1].starts_at >= 행.starts_at));
기록("없는 대회는 0행", (await 조회(`select * from qz_contests_public(gen_random_uuid())`)).length === 0);

// ── 8. 대회 단계 경계 ────────────────────────────────────────
for (const [이름, 시작, 종료, 기대] of [
  ["시작 1초 전 = upcoming", `now() + interval '1 second'`, `now() + interval '7 minutes'`, "upcoming"],
  ["시작 정각 = running", `now()`, `now() + interval '6 minutes'`, "running"],
  ["종료 정각 = running", `now() - interval '6 minutes'`, `now()`, "running"],
  ["종료 직후(−1초 시작) = ended", `now() - interval '7 minutes'`, `now() - interval '1 second'`, "ended"],
  ["종료 + 5분 − 1초 = ended", `now() - interval '11 minutes'`, `now() - interval '4 minutes 59 seconds'`, "ended"],
  ["종료 + 5분 정각 = revealed", `now() - interval '11 minutes'`, `now() - interval '5 minutes'`, "revealed"],
]) {
  기록(`단계 ${이름}`, (await 조회(`select qz_contest_stage(${시작}, ${종료}) as s`))[0].s === 기대);
}

// ── 9. 시작한 대회(시계를 돌릴 수 없어 트리거를 잠깐 꺼서 과거 시작 대회를 만든다) ─────────
const 시작대회 = await 대회만들기(출제자A, '[시험] 시작한 대회', 60, 30, 자료글);
const 시작초안 = await 문항저장(출제자A, 시작대회);
const 시작승인 = await 문항저장(출제자A, 시작대회);
await 조회(`select qz_set_approval($1,$2,true)`, [출제자A, 시작승인]);
await db.exec(`alter table qz_contests disable trigger qz_contests_guard`);
await 조회(`update qz_contests set starts_at = now() - interval '1 minute', ends_at = now() + interval '20 minutes' where id = $1`, [시작대회]);
await db.exec(`alter table qz_contests enable trigger qz_contests_guard`);
기록("(준비) 시작한 대회의 단계가 running", (await 조회(`select stage from qz_contests_public($1)`, [시작대회]))[0].stage === "running");
const 막혀야 = /대회가 시작되어/;
await 오류확인("시작 뒤 대회 수정 거부(함수)", `select qz_update_contest($1,$2,'새 제목',${분(60)},${분(90)})`, [출제자A, 시작대회], 막혀야);
await 오류확인("시작 뒤 대회 삭제 거부(함수)", `select qz_delete_contest($1,$2)`, [출제자A, 시작대회], 막혀야);
await 오류확인("시작 뒤 자료 저장 거부(함수)", `select qz_save_source($1,$2,'x')`, [출제자A, 시작대회], 막혀야);
await 오류확인("시작 뒤 문항 추가 거부(함수)", `select qz_save_question($1,$2,null,'본문',array['a','b','c','d'],1,null,null,null)`, [출제자A, 시작대회], 막혀야);
await 오류확인("시작 뒤 문항 수정 거부(함수)", `select qz_save_question($1,$2,$3,'본문',array['a','b','c','d'],1,null,null,null)`, [출제자A, 시작대회, 시작초안], 막혀야);
await 오류확인("시작 뒤 문항 삭제 거부(함수)", `select qz_delete_question($1,$2)`, [출제자A, 시작초안], 막혀야);
await 오류확인("시작 뒤 승인 거부(함수)", `select qz_set_approval($1,$2,true)`, [출제자A, 시작초안], 막혀야);
await 오류확인("시작 뒤 승인 취소 거부(함수)", `select qz_set_approval($1,$2,false)`, [출제자A, 시작승인], 막혀야);
// 함수를 거치지 않는 직접 쓰기(트리거)
await 오류확인("시작 뒤 제목 직접 수정 거부(트리거)", `update qz_contests set title = '바꿈' where id = $1`, [시작대회], 막혀야);
await 오류확인("시작 뒤 대회 직접 삭제 거부(트리거)", `delete from qz_contests where id = $1`, [시작대회], 막혀야);
await 오류확인("시작 뒤 자료 직접 수정 거부(트리거)", `update qz_contest_sources set source_text = 'x' where contest_id = $1`, [시작대회], /대회가 시작되어 자료/);
await 오류확인("시작 뒤 문항 직접 삽입 거부(트리거)", `insert into qz_questions (contest_id,body,choices,correct_choice) values ($1,'본문',array['a','b','c','d'],1)`, [시작대회], /대회가 시작되어 문항/);
await 오류확인("시작 뒤 정답 직접 수정 거부(트리거)", `update qz_questions set correct_choice = 2 where id = $1`, [시작승인], /대회가 시작되어 문항/);
await 오류확인("시작 뒤 문항 직접 삭제 거부(트리거)", `delete from qz_questions where id = $1`, [시작승인], /대회가 시작되어 문항/);
await 오류확인("시작 뒤 승인 직접 취소 거부(트리거)", `update qz_questions set approved = false where id = $1`, [시작승인], /대회가 시작되어 문항/);
const 시작뒤상태 = await 조회(`select (select count(*) from qz_questions where contest_id = $1) as n, (select approved from qz_questions where id = $2) as a, (select source_text from qz_contest_sources where contest_id = $1) as s`, [시작대회, 시작승인]);
기록("거부된 시도가 데이터를 바꾸지 않음", Number(시작뒤상태[0].n) === 2 && 시작뒤상태[0].a === true && 시작뒤상태[0].s === 자료글);

// ── 10. 대회 삭제(시작 전)와 연쇄 ───────────────────────────────
const 지울대회 = await 대회만들기(출제자A, '[시험] 지울 대회', 60, 30, 자료글);
const 지울승인 = await 문항저장(출제자A, 지울대회);
await 조회(`select qz_set_approval($1,$2,true)`, [출제자A, 지울승인]);
await 오류확인("남의 대회 삭제 거부", `select qz_delete_contest($1,$2)`, [출제자B, 지울대회], /자기 대회만/);
await 오류확인("응시자의 대회 삭제 거부", `select qz_delete_contest($1,$2)`, [응시자, 지울대회], /출제자만 할 수 있습니다/);
await 성공확인("시작 전 대회 삭제(자료·승인 문항 포함)", `select qz_delete_contest($1,$2)`, [출제자A, 지울대회]);
const 남음 = await 조회(`select (select count(*) from qz_contests where id=$1) as c, (select count(*) from qz_contest_sources where contest_id=$1) as s, (select count(*) from qz_questions where contest_id=$1) as q`, [지울대회]);
기록("삭제하면 자료와 문항도 함께 사라짐", Number(남음[0].c) + Number(남음[0].s) + Number(남음[0].q) === 0, JSON.stringify(남음));
// 문항 삭제
const 지울문항 = await 문항저장(출제자A, 대회);
await 오류확인("남의 문항 삭제 거부", `select qz_delete_question($1,$2)`, [출제자B, 지울문항], /자기 대회만/);
await 성공확인("시작 전 문항 삭제", `select qz_delete_question($1,$2)`, [출제자A, 지울문항]);
// 대회 수정(시작 전)
await 성공확인("시작 전 대회 수정", `select qz_update_contest($1,$2,'수정한 제목',${분(100)},${분(140)})`, [출제자A, 대회]);
await 오류확인("수정할 때도 길이 규칙", `select qz_update_contest($1,$2,'제목',${분(100)},${분(103)})`, [출제자A, 대회], /6분 이상/);

// ── 11. 권한과 RLS ─────────────────────────────────────────
for (const 표 of ["qz_contests", "qz_contest_sources", "qz_questions"]) {
  const 행 = (await 조회(`select relrowsecurity r, relforcerowsecurity f, (select count(*) from pg_policies p where p.tablename=$1) as p, relacl::text acl from pg_class where oid = ('public.'||$1)::regclass`, [표]))[0];
  기록(`${표}: RLS 켬·강제, 정책 0개`, 행.r && 행.f && Number(행.p) === 0, JSON.stringify(행));
  for (const 역할 of ["anon", "authenticated", "service_role"]) {
    for (const 권한 of ["select", "insert", "update", "delete", "truncate", "references", "trigger"]) {
      const 있음 = (await 조회(`select has_table_privilege($1, $2, $3) as v`, [역할, `public.${표}`, 권한]))[0].v;
      const 기대 = 역할 === "service_role" && 권한 === "select";
      if (있음 !== 기대) 기록(`${표} ${역할} ${권한}`, false, `있음=${있음} 기대=${기대}`);
    }
  }
}
기록("테이블 권한 21×3개 조합이 기대와 같음(어긋남이 있으면 위에 실패 줄이 나옴)", true);
const 함수들 = await 조회(`select p.proname, pg_get_function_identity_arguments(p.oid) as 인자, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') u, has_function_privilege('service_role', p.oid, 'execute') s, p.prosecdef d, p.proconfig::text c from pg_proc p where p.pronamespace='public'::regnamespace order by 1`);
const 서비스허용 = new Set(["qz_create_profile", "qz_create_contest", "qz_update_contest", "qz_delete_contest", "qz_save_source", "qz_save_question", "qz_delete_question", "qz_set_approval", "qz_contests_public", "qz_normalize", "qz_approval_violations"]);
for (const f of 함수들) {
  const 기대서비스 = 서비스허용.has(f.proname);
  기록(`함수 ${f.proname}(${f.인자.length > 40 ? "…" : f.인자}): anon·authenticated 실행 불가, service_role ${기대서비스 ? "가능" : "불가"}, search_path 고정`,
    !f.a && !f.u && f.s === 기대서비스 && /search_path/.test(f.c ?? ""), JSON.stringify(f));
}
// service_role로 실제 시도
await db.exec(`set role service_role`);
try {
  await 오류확인("service_role: 테이블 직접 삽입 거부", `insert into qz_contests (setter_id,title,starts_at,ends_at) values ($1,'x',${분(60)},${분(90)})`, [출제자A], /permission denied/);
  await 오류확인("service_role: 문항 직접 삭제 거부", `delete from qz_questions`, [], /permission denied/);
  await 성공확인("service_role: 열을 명시한 조회", `select id, title from qz_contests limit 1`);
  await 성공확인("service_role: 함수 호출(대회 목록)", `select * from qz_contests_public()`);
  await 오류확인("service_role: 안쪽 도우미 직접 호출 거부", `select qz_lock_owned_contest($1,$2,false)`, [출제자A, 대회], /permission denied/);
  await 오류확인("service_role: 트리거 함수 직접 호출 거부", `select qz_questions_freeze()`, [], /permission denied/);
} finally {
  await db.exec(`reset role`);
}
await db.exec(`set role anon`);
try {
  await 오류확인("anon: 테이블 조회 거부", `select id from qz_contests`, [], /permission denied/);
  await 오류확인("anon: 함수 호출 거부", `select * from qz_contests_public()`, [], /permission denied/);
  await 오류확인("anon: 자료 조회 거부", `select source_text from qz_contest_sources`, [], /permission denied/);
} finally {
  await db.exec(`reset role`);
}
await db.exec(`set role authenticated`);
try {
  await 오류확인("authenticated: 테이블 조회 거부", `select id from qz_questions`, [], /permission denied/);
  await 오류확인("authenticated: qz_set_approval 호출 거부", `select qz_set_approval($1,$2,true)`, [출제자A, 문항1], /permission denied/);
} finally {
  await db.exec(`reset role`);
}

console.log(`\n통과 ${통과}개, 실패 ${실패}개`);
process.exit(실패 === 0 ? 0 : 1);
