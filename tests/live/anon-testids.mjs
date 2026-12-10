// 로그인하지 않은 사람의 눈으로 배포 앱의 화면을 열고, 공고 2.6.11항의 점검 코드를 그대로 실행한다(TEST-PLAN T-01, T-02, T-12).
// 데이터를 바꾸지 않는다. 실행: node tests/evidence-run.mjs <번호> node tests/live/anon-testids.mjs <대회 번호>
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const 앱 = "https://quiz-contest-two.vercel.app";
const 대회 = process.argv[2];
if (!대회) throw new Error("대회 번호를 주세요");

const 공고 = readFileSync("docs/기말 과제 공고 261126.md", "utf8");
const 점검코드 = 공고.match(/```js\r?\n(\/\* 기말 과제 표지 점검[\s\S]*?)```/)?.[1];
if (!점검코드) throw new Error("공고에서 점검 코드를 찾지 못했습니다");

const 브라우저 = await chromium.launch({ channel: "msedge" });
const 화면 = await 브라우저.newPage();
const 글 = [];
화면.on("console", (m) => 글.push(m.text()));

for (const [이름, 경로] of [["T-01 첫 화면", "/"], ["T-02 /login", "/login"], ["T-12 대회 화면", `/contests/${대회}`]]) {
  await 화면.goto(`${앱}${경로}`, { waitUntil: "networkidle" });
  글.length = 0;
  await 화면.evaluate(점검코드);
  console.log(`\n== ${이름}(외부인)\n${글.join("\n")}`);
}
const 값 = await 화면.evaluate(() => {
  const 칸 = (t) => [...document.querySelectorAll(`[data-testid=${t}]`)].map((e) => e.innerText.trim());
  return {
    순위표: 칸("leaderboard-row").map((s) => s.replace(/\s+/g, " ")),
    숫자만: [...칸("rank"), ...칸("score"), ...칸("elapsed")].every((s) => /^\d+$/.test(s)),
    이메일: /[\w.+-]+@[\w-]+\.\w+/.test(document.documentElement.innerHTML),
    응시시작_내답안_자료: ["start-attempt", "my-answers", "source-text"].map((t) => 칸(t).length),
    build: 칸("build-sha")[0],
  };
});
console.log(`\n${JSON.stringify(값)}`);
await 브라우저.close();
