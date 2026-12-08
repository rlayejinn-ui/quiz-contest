// 비밀 값 검사(PLAN 2.3절). git grep을 셸 없이 불러 한글 경로 제외 조건이 깨지지 않게 한다.
// 값이 나오면 파일 이름과 줄 번호만 보여 주고 값은 출력하지 않는다.
import { spawnSync } from "node:child_process";

const 무늬 = "sb_secret_[A-Za-z0-9_-]{10,}|sk-or-[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{20,}\\.[A-Za-z0-9_-]{10,}";
const 인자 = ["-c", "core.quotepath=false", "grep", "-nE", 무늬, "--", ".", ":(exclude)docs/기말*"];
const 결과 = spawnSync("git", 인자, { encoding: "utf8" });

console.log(`명령: git grep -nE "${무늬}" -- . ":(exclude)docs/기말*"`);
console.log(`git grep 종료 코드: ${결과.status} (1이면 일치 없음)`);
if (결과.status === 1) {
  console.log("판정: 통과(값이 나오지 않음)");
  process.exit(0);
}
if (결과.status === 0) {
  console.log("일치한 위치(값은 가림):");
  for (const 줄 of 결과.stdout.trim().split("\n")) console.log(줄.split(":").slice(0, 2).join(":"));
} else {
  console.log(결과.stderr);
}
console.log("판정: 실패");
process.exit(1);
