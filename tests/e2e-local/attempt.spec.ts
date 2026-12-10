// 단계 3 화면 시험(로컬 앱 + 가짜 Supabase, TEST-PLAN 2.6절). 화면과 서버 액션의 동작만 본다.
// 지각 판정, 한 번 응시, 정답 공개 시각의 규칙은 tests/db-local, db/checks, tests/db가 확인한다.
import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { 표지 } from "../../src/lib/testids";

const 가짜 = "http://127.0.0.1:54399";
const 공고 = readFileSync("docs/기말 과제 공고 261126.md", "utf8").replace(/\r\n/g, "\n");
const 점검코드 = 공고.slice(공고.indexOf("#### 2.6.11")).match(/```js\n([\s\S]*?)\n```/)![1];

async function 표지점검(page: Page, 시험: string, 있어야: string[]) {
  const 출력: string[] = [];
  const 듣기 = (말: ConsoleMessage) => 출력.push(말.text());
  page.on("console", 듣기);
  await page.evaluate(점검코드);
  await expect.poll(() => 출력.some((글) => 글.startsWith("①"))).toBe(true);
  page.off("console", 듣기);
  const 결과 = 출력.find((글) => 글.startsWith("①"))!;
  console.log(`${시험}\n${결과}`);
  const 목록 = (기호: string) => {
    const 값 = 결과.match(new RegExp(`^${기호} .*?개: (.*)$`, "m"))![1];
    return 값 === "없음" ? [] : 값.split(", ");
  };
  expect(있어야.filter((이름) => !목록("①").includes(이름)), "①에 빠진 표지").toEqual([]);
  expect(목록("②"), "②(오타 의심)").toEqual([]);
}

async function 씨앗(page: Page, 제목: string): Promise<string> {
  const 응답 = await page.request.post(`${가짜}/test/seed`, { data: { title: 제목 } });
  return (await 응답.json()).contest_id;
}

async function 시간흐름(page: Page, 대회: string, 분: number, 응시만 = false) {
  await page.request.post(`${가짜}/test/pass`, { data: { contest_id: 대회, minutes: 분, attempts_only: 응시만 } });
}

async function 로그인(page: Page, 누구: "player" | "setter") {
  await page.goto("/login");
  await page.getByTestId(표지.로그인이메일).fill(`${누구}@fake.test`);
  await page.getByTestId(표지.로그인비밀번호).fill("fake-password");
  await page.getByTestId(표지.로그인제출).click();
  await expect(page.getByTestId(표지.로그아웃)).toBeVisible();
}

const 결과 = (page: Page) => page.getByTestId(표지.결과);
const 문항 = (page: Page) => page.getByTestId(표지.응시문항);
const 고르기 = (page: Page, 글: string) => page.getByTestId(표지.답선택지).filter({ hasText: 글 }).locator("input").check();

async function 응시시작(page: Page, 대회: string) {
  await page.goto(`/contests/${대회}`);
  await page.getByTestId(표지.응시시작).click();
  await page.waitForURL(`**/contests/${대회}/attempt`);
  await expect(문항(page)).toHaveCount(5);
}

test("응시 시작 → 한 화면에 전체 문항 → 이어 풀기 → 제출 → 내 답안과 순위표", async ({ page }) => {
  await 로그인(page, "player");
  const 대회 = await 씨앗(page, "[시험] 응시");
  await page.goto(`/contests/${대회}`);
  await 표지점검(page, "대회 화면(응시자, 시작 전)", ["start-attempt", "result", "build-sha", "submitter"]);
  await 응시시작(page, 대회);

  await 표지점검(page, "응시 화면", ["attempt-question", "answer-choice", "submit-answers", "result"]);
  await expect(결과(page)).toHaveCount(1);
  for (let 칸 = 0; 칸 < 5; 칸 += 1) await expect(문항(page).nth(칸).getByTestId(표지.답선택지)).toHaveCount(4);
  await expect(page.getByRole("button", { name: "다음" })).toHaveCount(0);
  await expect(page.locator("main")).toContainText(/남은 시간: (5:00|4:\d\d)/);

  // 맞는 답 2개, 틀린 답 1개를 고르고 새로 고쳐도 남는다
  await 고르기(page, "맞는 보기 1");
  await 고르기(page, "맞는 보기 2");
  await 고르기(page, "틀린 보기 3-1");
  await page.reload();
  await expect(page.locator("input[type=radio]:checked")).toHaveCount(3);

  // 대회 화면에는 이어 풀기만 있고 start-attempt 표지는 없다
  await page.goto(`/contests/${대회}`);
  await expect(page.getByTestId(표지.응시시작)).toHaveCount(0);
  await page.getByRole("link", { name: "이어 풀기" }).click();
  await page.waitForURL("**/attempt");
  await expect(page.locator("input[type=radio]:checked")).toHaveCount(3);

  await page.getByTestId(표지.답제출).click();
  await expect(결과(page)).toHaveText("제출: 점수 2점");
  await expect(문항(page)).toHaveCount(5);
  await expect(page.getByTestId(표지.답제출)).toHaveCount(0);
  await expect(page.locator("input[type=radio]:checked")).toHaveCount(3);

  // 낸 뒤에 다시 들어오면 결과만 보인다
  await page.reload();
  await expect(결과(page)).toHaveText("제출: 점수 2점");
  await expect(문항(page)).toHaveCount(0);
  await expect(page.getByTestId(표지.답제출)).toHaveCount(0);

  await page.goto(`/contests/${대회}`);
  await expect(page.getByTestId(표지.내점수)).toHaveText("2");
  await expect(page.getByTestId(표지.내답안행)).toHaveCount(5);
  await expect(page.getByTestId(표지.내선택)).toHaveText(["맞는 보기 1", "맞는 보기 2", "틀린 보기 3-1", "답 없음", "답 없음"]);
  await expect(page.getByTestId(표지.정답선택)).toHaveCount(0);
  await expect(page.getByTestId(표지.내답안)).not.toContainText("[시험] 응시 문항");
  await expect(page.getByTestId(표지.순위표행)).toHaveCount(1);
  await expect(page.getByTestId(표지.순위)).toHaveText("1");
  await expect(page.getByTestId(표지.이름)).toHaveText("시험응시자");
  await expect(page.getByTestId(표지.점수)).toHaveText("2");
  await expect(page.getByTestId(표지.걸린시간)).toHaveText(/^\d+$/);
  await 표지점검(page, "대회 화면(응시자, 제출 뒤)", [
    "my-answers", "my-score", "my-answer-row", "my-choice", "leaderboard-row", "rank", "name", "score", "elapsed",
  ]);

  // 공개 시각 뒤에는 본문과 정답이 보인다
  await 시간흐름(page, 대회, 70);
  await page.reload();
  await expect(page.getByTestId(표지.정답선택)).toHaveText([1, 2, 3, 4, 5].map((번호) => `맞는 보기 ${번호}`));
  await expect(page.getByTestId(표지.내답안)).toContainText("[시험] 응시 문항 1");
});

test("5분이 지나도 문항과 선택지가 남고, 내면 지각 0점으로 접수한다", async ({ page }) => {
  await 로그인(page, "player");
  const 대회 = await 씨앗(page, "[시험] 지각");
  await 응시시작(page, 대회);
  await 시간흐름(page, 대회, 6, true);
  await page.reload();

  await expect(page.locator("main")).toContainText("남은 시간: 0:00");
  await expect(page.locator("main")).toContainText("지각으로 접수되어 0점");
  await expect(문항(page)).toHaveCount(5);
  await expect(page.getByTestId(표지.답선택지)).toHaveCount(20);
  await 고르기(page, "맞는 보기 1");
  await expect(page.getByTestId(표지.답제출)).toBeEnabled();
  await page.getByTestId(표지.답제출).click();
  await expect(결과(page)).toHaveText("지각: 제한 시간이 지나 0점으로 기록했습니다");

  await page.goto(`/contests/${대회}`);
  await expect(page.getByTestId(표지.내점수)).toHaveText("0");
  await expect(page.getByTestId(표지.순위표행)).toHaveCount(0);
});

test("대회가 끝난 뒤에도 시작한 응시는 이어 풀어 낼 수 있고, 새 응시는 시작할 수 없다", async ({ page }) => {
  await 로그인(page, "player");
  const 대회 = await 씨앗(page, "[시험] 종료 뒤");
  await 응시시작(page, 대회);
  await 시간흐름(page, 대회, 61);

  await page.goto(`/contests/${대회}`);
  await expect(page.getByTestId(표지.응시시작)).toHaveCount(0);
  await page.getByRole("link", { name: "이어 풀기" }).click();
  await expect(문항(page)).toHaveCount(5);
  await page.getByTestId(표지.답제출).click();
  await expect(결과(page)).toHaveText(/^지각:/);

  const 새대회 = await 씨앗(page, "[시험] 끝난 대회");
  await 시간흐름(page, 새대회, 61);
  await page.goto(`/contests/${새대회}`);
  await expect(page.getByTestId(표지.응시시작)).toHaveCount(0);
  await expect(page.locator("main")).toContainText("대회가 끝나 응시를 시작할 수 없습니다");
  await page.goto(`/contests/${새대회}/attempt`);
  await page.waitForURL(`**/contests/${새대회}`);
});

test("다른 탭에서 이미 낸 응시를 또 내면 막힘이 보이고 고른 답이 남는다", async ({ page, context }) => {
  await 로그인(page, "player");
  const 대회 = await 씨앗(page, "[시험] 두 번 제출");
  await 응시시작(page, 대회);
  const 둘째 = await context.newPage();
  await 둘째.goto(`/contests/${대회}/attempt`);
  await 고르기(둘째, "맞는 보기 1");

  await page.getByTestId(표지.답제출).click();
  await expect(결과(page)).toHaveText("제출: 점수 0점");
  await 둘째.getByTestId(표지.답제출).click();
  await expect(결과(둘째)).toHaveText("막힘: 이미 냈음");
  await expect(둘째.locator("input[type=radio]:checked")).toHaveCount(1);
  await expect(문항(둘째)).toHaveCount(5);
});

test("화면 이탈은 한 번에 1씩 세고 출제자의 응시 목록에 보인다", async ({ page, browser }) => {
  await 로그인(page, "player");
  const 대회 = await 씨앗(page, "[시험] 이탈");
  await 응시시작(page, 대회);
  await expect(page.getByTestId(표지.답제출)).toBeEnabled();
  const 벗어남 = () => page.evaluate(() => window.dispatchEvent(new Event("blur")));
  const 돌아옴 = () => page.evaluate(() => window.dispatchEvent(new Event("focus")));

  await 벗어남();
  await 벗어남(); // 겹쳐 온 이벤트는 한 번으로 센다
  await expect(page.locator("main")).toContainText("1번 벗어났습니다");
  await 돌아옴();
  await 벗어남();
  await expect(page.locator("main")).toContainText("2번 벗어났습니다");

  const 출제자창 = await browser.newContext();
  const 출제자 = await 출제자창.newPage();
  await 로그인(출제자, "setter");
  await 출제자.goto(`/contests/${대회}`);
  await expect(출제자.getByRole("listitem").filter({ has: 출제자.getByTestId(표지.이탈횟수) })).toContainText("시험응시자: 응시 중");
  await expect(출제자.getByTestId(표지.이탈횟수)).toHaveText("2");
  await 출제자창.close();
});
