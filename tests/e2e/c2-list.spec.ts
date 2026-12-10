// C2(TEST-PLAN 6절, 공고 2.6.1항): 대회가 50개여도 첫 화면에 모두 보이고 쪽 나누기, 「더 보기」가 없다.
// secret 키로 시작 전 시험 대회 50개를 만들고 끝에서 지운다. 진행 중·끝난 대회는 지울 수 없어 여기서 만들지 않는다.
// 마감 뒤에는 돌리지 않는다(DB를 바꾼다).
import { 계정값, expect, test } from "./fixtures";

const 머리 = "[시험] 목록 ";

async function db(경로: string, 본문?: unknown) {
  const 응답 = await fetch(`${계정값("NEXT_PUBLIC_SUPABASE_URL")}/rest/v1/${경로}`, {
    method: 본문 ? "POST" : "GET",
    headers: { apikey: 계정값("SUPABASE_SECRET_KEY"), "Content-Type": "application/json" },
    body: 본문 ? JSON.stringify(본문) : undefined,
  });
  const 글 = await 응답.text();
  if (!응답.ok) throw new Error(`DB 요청 실패 ${응답.status}`);
  return 글 ? JSON.parse(글) : null;
}

const 시험대회 = () => db(`qz_contests?select=id&title=like.${encodeURIComponent(머리)}*`) as Promise<{ id: string }[]>;
let 출제자 = "";

test.beforeAll(async () => {
  출제자 = (await db(`qz_profiles?select=user_id&display_name=eq.${encodeURIComponent("출제자1")}`))[0].user_id;
  const 시작 = Date.now() + 14 * 86_400_000;
  for (let 순서 = 1; 순서 <= 50; 순서 += 1) {
    await db("rpc/qz_create_contest", {
      p_setter: 출제자,
      p_title: `${머리}${순서}`,
      p_starts: new Date(시작).toISOString(),
      p_ends: new Date(시작 + 600_000).toISOString(),
    });
  }
});

test.afterAll(async () => {
  for (const 대회 of await 시험대회()) await db("rpc/qz_delete_contest", { p_setter: 출제자, p_contest: 대회.id });
  console.log(`정리 뒤 남은 목록 시험 대회: ${(await 시험대회()).length}개`);
});

test("C2 로그아웃 첫 화면에 대회 50개의 contest-link가 모두 보인다", async ({ page }) => {
  await page.goto("/");
  const 링크 = page.getByTestId("contest-link").filter({ hasText: 머리 });
  await expect(링크).toHaveCount(50);
  for (const 하나 of await 링크.all()) await expect(하나).toBeVisible();
  console.log(`contest-link 전체 ${await page.getByTestId("contest-link").count()}개, 그 가운데 시험 대회 50개`);
  await expect(page.getByRole("button", { name: /더 보기/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /더 보기|다음/ })).toHaveCount(0);
});

test("T-01 contest-link: 대회가 있을 때 로그아웃 첫 화면", async ({ page }) => {
  await page.goto("/");
  for (const 이름 of ["login-email", "login-password", "login-submit", "login-github", "build-sha", "submitter"]) {
    await expect(page.getByTestId(이름)).toHaveCount(1);
  }
  await expect(page.getByTestId("contest-link").first()).toBeVisible();
  await expect(page.getByTestId("contest-new")).toHaveCount(0);
  await expect(page.getByTestId("logout")).toHaveCount(0);
});
