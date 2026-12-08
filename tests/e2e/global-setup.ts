// 모든 P 시험의 시작: 배포 판을 확인한다(TEST-PLAN 2.1절). 다르면 시험을 하나도 돌리지 않는다.
import { execFileSync } from "node:child_process";
import { 로컬앱인가, 앱주소, 저장소루트 } from "./env";

// 배포 결과에 영향을 주는 파일. 문서와 시험 코드만 다른 것은 같은 앱으로 본다.
const 배포파일 = [
  "src",
  "public",
  "next.config.ts",
  "package-lock.json",
  "tsconfig.json",
  ":(exclude)*.test.*",
  ":(exclude)*.spec.*",
];

function git(...인자: string[]): string {
  return execFileSync("git", 인자, { cwd: 저장소루트, encoding: "utf8" }).trim();
}

export default async function 판확인() {
  const 응답 = await fetch(`${앱주소}/login`);
  const 번호 = (await 응답.text()).match(/data-testid="build-sha">([^<]*)</)?.[1];
  console.log(`대상: ${앱주소} (HTTP ${응답.status})`);
  console.log(`build-sha=${번호 ?? "(없음)"}, HEAD=${git("rev-parse", "--short=7", "HEAD")}`);

  if (로컬앱인가) {
    console.log("로컬 주소이므로 배포 판 확인은 건너뛴다(시험 코드 점검용 실행).");
    return;
  }

  const 원격 = git("rev-parse", "--short=7", "origin/main");
  if (번호 !== 원격) {
    throw new Error(`배포 판(${번호})이 origin/main(${원격})과 다릅니다. 배포가 끝난 뒤 다시 돌리세요.`);
  }
  const 다른파일 = git("diff", "--name-only", "origin/main", "--", ...배포파일);
  const 새파일 = git("ls-files", "--others", "--exclude-standard", "--", "src", "public");
  if (다른파일 || 새파일) {
    throw new Error(`로컬의 앱 코드가 배포 판과 다릅니다:\n${[다른파일, 새파일].filter(Boolean).join("\n")}`);
  }
  console.log(`origin/main=${원격}, 배포에 영향을 주는 파일은 로컬과 같음`);
}
