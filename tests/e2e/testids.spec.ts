// 채점용 표지 점검(TEST-PLAN 8절 T-01~T-03). 공고 2.6.11항의 점검 코드를 공고 파일에서 그대로 읽어 실행한다.
import type { ConsoleMessage, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { 저장소루트 } from "./env";
import { expect, test, 계정값, 숨겨서채우기 } from "./fixtures";

const 공고 = readFileSync(join(저장소루트, "docs", "기말 과제 공고 261126.md"), "utf8").replace(/\r\n/g, "\n");
const 점검코드 = 공고.slice(공고.indexOf("#### 2.6.11")).match(/```js\n([\s\S]*?)\n```/)?.[1];

// 공고에 없는 이름 가운데 허용하는 것은 승인 취소 단추 하나다.
const 허용하는예외 = ["question-unapprove"];

async function 표지점검(page: Page) {
  if (!점검코드) throw new Error("공고에서 점검 코드를 찾지 못했습니다");
  const 출력: string[] = [];
  const 듣기 = (말: ConsoleMessage) => 출력.push(말.text());
  page.on("console", 듣기);
  await page.evaluate(점검코드);
  await expect.poll(() => 출력.some((글) => 글.startsWith("①"))).toBe(true);
  page.off("console", 듣기);
  const 결과 = 출력.find((글) => 글.startsWith("①"))!;
  console.log(결과);

  const 목록 = (기호: "①" | "②") => {
    const 값 = 결과.match(new RegExp(`^${기호} .*?개: (.*)$`, "m"))?.[1];
    if (값 === undefined) throw new Error(`점검 코드의 ${기호} 줄을 읽지 못했습니다`);
    return 값 === "없음" ? [] : 값.split(", ");
  };
  return { 있는표지: 목록("①"), 모르는이름: 목록("②") };
}

async function 표지확인(page: Page, 있어야: string[], 없어야: string[]) {
  const { 있는표지, 모르는이름 } = await 표지점검(page);
  expect(
    있어야.filter((이름) => !있는표지.includes(이름)),
    "①에 빠진 표지",
  ).toEqual([]);
  expect(
    없어야.filter((이름) => 있는표지.includes(이름)),
    "①에 있으면 안 되는 표지",
  ).toEqual([]);
  expect(
    모르는이름.filter((이름) => !허용하는예외.includes(이름)),
    "②(오타 의심)",
  ).toEqual([]);
  await expect(page.getByTestId("submitter")).toHaveText("1931 김예진");
}

const 로그인칸 = ["login-email", "login-password", "login-submit", "login-github"];

test("T-01 첫 화면, 로그아웃", async ({ page }) => {
  await page.goto("/");
  await 표지확인(page, [...로그인칸, "build-sha", "submitter"], ["logout", "contest-new"]);
});

test.fixme("T-01 contest-link (대회가 생기는 단계 2에서 켬)", () => {});

test("T-02 /login, 로그아웃", async ({ page }) => {
  await page.goto("/login");
  await 표지확인(page, [...로그인칸, "build-sha", "submitter"], ["logout"]);
});

test("T-03 첫 화면, 출제자 로그인", { tag: "@계정" }, async ({ page }) => {
  const 이메일 = 계정값("TEST_SETTER1_EMAIL");
  const 비밀번호 = 계정값("TEST_SETTER1_PASSWORD");

  await page.goto("/login");
  await 숨겨서채우기(page.getByTestId("login-email"), 이메일, "이메일");
  await 숨겨서채우기(page.getByTestId("login-password"), 비밀번호, "비밀번호");
  await page.getByTestId("login-submit").click();
  const 로그인됨 = await page
    .getByTestId("logout")
    .waitFor({ timeout: 20_000 })
    .then(
      () => true,
      () => false,
    );
  // 실패한 로그인 화면에는 입력한 값이 남아 있으므로 비운 뒤에 실패를 알린다.
  if (!로그인됨) await page.goto("about:blank");
  expect(로그인됨, "출제자 계정 로그인").toBe(true);

  await page.goto("/");
  await expect(page.locator("header")).toContainText("(출제자)");
  await 표지확인(page, ["logout", "build-sha", "submitter"], ["login-email", "login-password", "login-submit"]);
});

test.fixme("T-03 contest-link, contest-new (단계 2에서 켬)", () => {});
