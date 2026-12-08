// 증거 실행기(TEST-PLAN 9.1절). 명령을 실행하고 아래를 한 파일에 가공 없이 남긴다.
//   실행 시각, git log -1 --oneline, git status --short, 명령줄, 표준 출력과 표준 오류 원문, 종료 코드
//
// 사용법: node tests/evidence-run.mjs <사례번호> [--고친뒤] <명령> [인자...]
//   기본 이름표는 「고치기전」, --고친뒤를 주면 「고친뒤」다.
//   결과 파일: report/evidence/<사례번호>/run-<이름표>-<커밋 앞 7자리>-<시각>.txt
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const 인자 = process.argv.slice(2);
const 사례번호 = 인자.shift();
let 이름표 = "고치기전";
if (인자[0] === "--고친뒤") {
  이름표 = "고친뒤";
  인자.shift();
}

if (!사례번호 || !/^[A-Za-z0-9_-]+$/.test(사례번호) || 인자.length === 0) {
  console.error("사용법: node tests/evidence-run.mjs <사례번호> [--고친뒤] <명령> [인자...]");
  process.exit(2);
}

function 실행(명령줄) {
  const 결과 = spawnSync(명령줄, {
    shell: true,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    // 시험이 실패 화면을 같은 증거 폴더에 저장할 수 있게 번호를 넘긴다(TEST-PLAN 9.2절).
    env: { ...process.env, EVIDENCE_ID: 사례번호 },
  });
  return {
    출력: (결과.stdout ?? "") + (결과.stderr ?? ""),
    종료코드: 결과.status ?? -1,
  };
}

const 시각 = new Date();
const 파일용시각 = 시각.toISOString().replace(/[:.]/g, "-");
const 커밋줄 = 실행("git log -1 --oneline").출력.trim();
const 커밋번호 = 실행("git rev-parse --short=7 HEAD").출력.trim() || "없음";
const 변경상태 = 실행("git status --short").출력.trimEnd();
// 공백이나 따옴표가 든 인자는 큰따옴표로 감싸 한 덩어리로 넘긴다. 인자가 하나면 명령줄 전체로 본다.
const 따옴표처리 = (값) => (/[\s"']/.test(값) ? `"${값.replace(/"/g, '\\"')}"` : 값);
const 명령줄 = 인자.length === 1 ? 인자[0] : 인자.map(따옴표처리).join(" ");
const 실행결과 = 실행(명령줄);

const 본문 = [
  `실행 시각: ${시각.toISOString()}`,
  `이름표: ${이름표}`,
  `git log -1 --oneline: ${커밋줄}`,
  "git status --short:",
  변경상태 === "" ? "(변경 없음)" : 변경상태,
  `명령: ${명령줄}`,
  "----- 출력 원문 시작 -----",
  실행결과.출력.trimEnd(),
  "----- 출력 원문 끝 -----",
  `종료 코드: ${실행결과.종료코드}`,
  "",
].join("\n");

const 폴더 = join("report", "evidence", 사례번호);
mkdirSync(폴더, { recursive: true });
const 파일 = join(폴더, `run-${이름표}-${커밋번호}-${파일용시각}.txt`);
writeFileSync(파일, 본문, "utf8");

console.log(본문);
console.log(`저장: ${파일}`);
process.exit(실행결과.종료코드 === 0 ? 0 : 1);
