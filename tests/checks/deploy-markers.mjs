// 배포 점검(PLAN 7.1절 확인 항목): 배포 상태, build-sha, submitter, 공고 2.6.11항의 표지 점검 코드.
// 점검 코드는 공고 파일에서 그대로 읽어 로그인하지 않은 화면에서 실행한다(화면의 표지를 읽고 콘솔에 찍기만 한다).
// 사용법: node tests/checks/deploy-markers.mjs   (증거: node tests/evidence-run.mjs <번호> 로 감싼다)
import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const 앱주소 = process.env.APP_URL ?? "https://quiz-contest-two.vercel.app";
const 저장소 = "rlayejinn-ui/quiz-contest";
const 필요한표지 = ["login-email", "login-password", "login-submit", "login-github", "build-sha", "submitter"];

function 실행(명령, 인자) {
  const 결과 = spawnSync(명령, 인자, { encoding: "utf8" });
  return { 출력: (결과.stdout ?? "").trim(), 오류: (결과.stderr ?? "").trim(), 코드: 결과.status };
}

const 공고 = readFileSync("docs/기말 과제 공고 261126.md", "utf8").replace(/\r\n/g, "\n");
const 점검코드 = 공고.slice(공고.indexOf("#### 2.6.11")).match(/```js\n([\s\S]*?)\n```/)?.[1];
if (!점검코드) throw new Error("공고에서 점검 코드를 찾지 못함");

const 배포커밋 = 실행("git", ["rev-parse", "origin/main"]).출력;
const 기대번호 = 배포커밋.slice(0, 7);
console.log(`origin/main: ${기대번호}`);

const gh = process.env.GH_PATH ?? "C:\\Program Files\\GitHub CLI\\gh.exe";
const 상태 = 실행(gh, [
  "api",
  `repos/${저장소}/commits/${배포커밋}/status`,
  "--jq",
  '.state, (.statuses[] | "\\(.context): \\(.state) \\(.description)")',
]);
console.log("깃허브에 기록된 배포 상태(Vercel):");
console.log(상태.코드 === 0 ? 상태.출력 : `조회 실패(${상태.코드}): ${상태.오류}`);

let 실패수 = 상태.코드 === 0 && 상태.출력.split("\n")[0] === "success" ? 0 : 1;
const 브라우저 = await chromium.launch({ channel: "msedge" });
try {
  for (const 경로 of ["/", "/login"]) {
    const page = await (await 브라우저.newContext()).newPage();
    const 콘솔 = [];
    page.on("console", (말) => 콘솔.push(말.text()));
    const 응답 = await page.goto(앱주소 + 경로, { waitUntil: "networkidle" });
    const 번호 = await page.getByTestId("build-sha").innerText();
    const 제출자 = await page.getByTestId("submitter").innerText();
    await page.evaluate(점검코드);
    const 있는표지 = await page.$$eval("[data-testid]", (요소들) => 요소들.map((e) => e.getAttribute("data-testid")));
    const 빠진것 = 필요한표지.filter((이름) => !있는표지.includes(이름));
    const 오타없음 = 콘솔.some((줄) => /②[^\n]*0개: 없음/.test(줄));

    console.log(`\n===== ${앱주소}${경로} (로그인하지 않음) =====`);
    console.log(`HTTP ${응답.status()}, 최종 주소 ${page.url()}`);
    console.log(`build-sha=${번호} (origin/main과 ${번호 === 기대번호 ? "같음" : "다름"})`);
    console.log(`submitter=${제출자}`);
    console.log("점검 코드의 콘솔 출력 원문:");
    console.log(콘솔.join("\n"));
    console.log(`필요한 표지 중 빠진 것: ${빠진것.join(", ") || "없음"}`);
    if (응답.status() !== 200 || 번호 !== 기대번호 || 제출자 !== "1931 김예진" || 빠진것.length > 0 || !오타없음) 실패수 += 1;
  }
} finally {
  await 브라우저.close();
}
console.log(`\n판정: ${실패수 === 0 ? "통과" : `실패 ${실패수}건`}`);
process.exit(실패수 === 0 ? 0 : 1);
