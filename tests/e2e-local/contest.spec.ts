// 단계 2 화면 시험(로컬 앱 + 가짜 Supabase, TEST-PLAN 2.6절). 화면과 서버 액션의 동작만 본다.
// DB 규칙(길이, 소유, 승인 조건 4가지, 시작 뒤 수정 금지)은 tests/db와 db/checks가 확인한다.
// 확인: F-1, F-2, F-8(키 없음), B-08(두 시각 형식), C4, C5, T-04, T-05, H-13(HTML은 글자로), 홈 목록.
import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { 표지 } from "../../src/lib/testids";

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
  expect(목록("②").filter((이름) => 이름 !== 표지.문항승인취소), "②(오타 의심)").toEqual([]);
}

async function 출제자로그인(page: Page) {
  await page.goto("/login");
  await page.getByTestId(표지.로그인이메일).fill("setter@fake.test");
  await page.getByTestId(표지.로그인비밀번호).fill("fake-password");
  await page.getByTestId(표지.로그인제출).click();
  await expect(page.getByTestId(표지.로그아웃)).toBeVisible();
}

async function 대회개최(page: Page, 제목: string, 시작: string, 종료: string) {
  await page.goto("/");
  await page.getByTestId(표지.대회개최).click();
  await page.waitForURL("**/contests/new");
  await page.getByTestId(표지.대회제목).fill(제목);
  await page.getByTestId(표지.대회시작).fill(시작);
  await page.getByTestId(표지.대회종료).fill(종료);
  await page.getByTestId(표지.대회저장).click();
}

async function 문항입력(page: Page, 본문: string, 출처 = "가상 교과서") {
  await page.getByTestId(표지.문항본문).fill(본문);
  for (const [순서, 이름] of [표지.문항선택지1, 표지.문항선택지2, 표지.문항선택지3, 표지.문항선택지4].entries()) {
    await page.getByTestId(이름).fill(`보기 ${순서 + 1}`);
  }
  await page.getByTestId(표지.문항정답).fill("2");
  await page.getByTestId(표지.문항근거문장).fill("가상의 근거 문장이다.");
  await page.getByTestId(표지.문항근거출처).fill(출처);
}

const 결과 = (page: Page) => page.getByTestId(표지.결과);
const 카드 = (page: Page, 본문: string) => page.locator("article").filter({ has: page.getByText(본문, { exact: true }) });

test("F-1, B-08, T-04: 개최(두 시각 형식)하면 대회 화면과 첫 화면 목록에 한국 시각으로 보인다", async ({ page }) => {
  await 출제자로그인(page);
  await page.goto("/contests/new");
  await 표지점검(page, "T-04 /contests/new", [
    "contest-title", "contest-starts", "contest-ends", "contest-save", "logout", "build-sha", "submitter",
  ]);
  await expect(결과(page)).toHaveCount(1);

  for (const [제목, 시작, 종료] of [
    ["[시험] 형식1", "2027-01-15T09:00", "2027-01-15T09:30"],
    ["[시험] 형식2", "2027-01-15T09:00:00+09:00", "2027-01-15T09:30:00+09:00"],
  ]) {
    await 대회개최(page, 제목, 시작, 종료);
    await page.waitForURL(/\/contests\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(제목);
    await expect(page.locator("main")).toContainText("2027-01-15 09:00");
    await page.goto("/");
    const 항목 = page.getByRole("listitem").filter({ has: page.getByTestId(표지.대회링크).getByText(제목, { exact: true }) });
    await expect(항목).toContainText("시작 전");
    await expect(항목).toContainText("2027-01-15 09:00");
  }
});

test("개최가 거부되면 「막힘」이 보이고 입력이 남는다", async ({ page }) => {
  await 출제자로그인(page);
  await 대회개최(page, "[시험] 거부", "2027-13-45T09:00", "2027-01-15T09:30");
  await expect(결과(page)).toHaveText(/^막힘:/);
  await expect(page.getByTestId(표지.대회제목)).toHaveValue("[시험] 거부");
  await expect(page.getByTestId(표지.대회시작)).toHaveValue("2027-13-45T09:00");
});

test("F-2, C4, C5, F-8, T-05, H-13: 자료, 문항, 승인, AI 초안 실패 안내", async ({ page }) => {
  let 대화상자 = 0;
  page.on("dialog", async (창) => {
    대화상자 += 1;
    await 창.dismiss();
  });
  await 출제자로그인(page);
  await 대회개최(page, "[시험] 출제", "2027-01-16T09:00", "2027-01-16T09:30");
  await page.waitForURL(/\/contests\/[0-9a-f-]{36}$/);
  await expect(결과(page)).toHaveCount(1);

  // C4: 자료 저장이 문항 폼에 넣어 둔 값을 지우지 않는다.
  const 초안들 = ["첫째 초안 본문", "둘째 초안 본문", "<script>alert(1)</script> <b>굵게</b>"];
  await 문항입력(page, 초안들[0]);
  await page.getByTestId(표지.자료칸).fill("가상의 자료. 가상의 근거 문장이다.");
  await page.getByTestId(표지.자료저장).click();
  await expect(결과(page)).not.toHaveText("");
  await expect(결과(page)).not.toHaveText(/^(막힘|실패):/);
  await expect(page.getByTestId(표지.문항본문)).toHaveValue(초안들[0]);

  // 저장에 성공하면 문항 칸이 비워지고 카드가 생긴다.
  await page.getByTestId(표지.문항저장).click();
  await expect(카드(page, 초안들[0])).toHaveCount(1);
  await expect(page.getByTestId(표지.문항본문)).toHaveValue("");
  for (const 본문 of 초안들.slice(1)) {
    await 문항입력(page, 본문);
    await page.getByTestId(표지.문항저장).click();
    await expect(카드(page, 본문)).toHaveCount(1);
  }

  // C5: 본문은 일반 글 요소에 있고, 그 카드 안에 승인 단추가 하나, 다른 초안의 본문은 없다.
  for (const 본문 of 초안들) {
    await expect(카드(page, 본문).getByTestId(표지.문항승인)).toHaveCount(1);
    for (const 다른 of 초안들.filter((글) => 글 !== 본문)) {
      await expect(카드(page, 본문).getByText(다른, { exact: true })).toHaveCount(0);
    }
  }
  // H-13: HTML은 글자로만 보인다.
  expect(대화상자).toBe(0);
  await expect(page.locator("article b")).toHaveCount(0);
  await expect(page.locator("article script")).toHaveCount(0);

  await 표지점검(page, "T-05 대회 화면(출제자, 시작 전)", [
    "source-text", "source-save", "ai-draft", "question-body", "question-choice-1", "question-choice-2",
    "question-choice-3", "question-choice-4", "question-correct", "question-criterion", "question-evidence",
    "question-evidence-source", "question-save", "question-approve", "result", "build-sha", "submitter",
  ]);

  // F-2: 승인하면 그 카드의 승인 단추가 사라지고 승인 취소 단추가 생긴다.
  await 카드(page, 초안들[0]).getByTestId(표지.문항승인).click();
  await expect(카드(page, 초안들[0]).getByTestId(표지.문항승인)).toHaveCount(0);
  await expect(카드(page, 초안들[0]).getByTestId(표지.문항승인취소)).toHaveCount(1);
  await expect(page.getByTestId(표지.문항승인)).toHaveCount(2);

  // 거부 사유가 화면의 하나뿐인 `result`에 보인다.
  await 문항입력(page, "출처 없는 초안", "");
  await page.getByTestId(표지.문항저장).click();
  await 카드(page, "출처 없는 초안").getByTestId(표지.문항승인).click();
  await expect(결과(page)).toHaveText("막힘: 문항 1번: 근거의 출처가 비어 있습니다");
  await expect(결과(page)).toHaveCount(1);

  // F-8: 키가 없으면 「실패」와 손으로 넣는 안내. 입력 칸은 계속 쓸 수 있다.
  await page.getByTestId(표지.AI초안).click();
  await expect(결과(page)).toHaveText(/^실패:.*직접 입력하세요/);
  console.log(`F-8 result: ${await 결과(page).innerText()}`);
  await expect(page.getByTestId(표지.문항본문)).toBeEditable();
});

test("출처가 빈 초안은 카드에서 출처를 넣어 승인할 수 있다(AI 초안)", async ({ page }) => {
  await 출제자로그인(page);
  await 대회개최(page, "[시험] 출처 넣기", "2027-01-17T09:00", "2027-01-17T09:30");
  await page.waitForURL(/\/contests\/[0-9a-f-]{36}$/);
  const 본문 = "출처를 나중에 넣는 초안";
  await 문항입력(page, 본문, "");
  await page.getByTestId(표지.문항저장).click();
  await expect(카드(page, 본문)).toContainText("근거의 출처: (없음)");

  await 카드(page, 본문).getByLabel("근거의 출처 입력").fill("가상 안내문", { timeout: 5_000 });
  await 카드(page, 본문).getByRole("button", { name: "출처 저장" }).click();
  await expect(결과(page)).toHaveText("출처를 저장했습니다");
  await expect(카드(page, 본문)).toContainText("근거의 출처: 가상 안내문");
  // 다른 칸은 그대로이고, 손으로 넣는 칸의 표지는 화면에 하나뿐이다.
  await expect(카드(page, 본문)).toContainText("정답: 2번");
  await expect(카드(page, 본문)).toContainText("근거 문장: 가상의 근거 문장이다.");
  await expect(카드(page, 본문).getByRole("listitem")).toHaveText(["보기 1", "보기 2", "보기 3", "보기 4"]);
  await expect(page.getByTestId(표지.문항근거출처)).toHaveCount(1);

  await 카드(page, 본문).getByTestId(표지.문항승인).click();
  await expect(카드(page, 본문).getByTestId(표지.문항승인취소)).toHaveCount(1);
  await expect(카드(page, 본문).getByLabel("근거의 출처 입력")).toHaveCount(0);
});
