// 배포 앱의 외부인(로그인 안 함) 접근을 요청으로 확인한다(공고 2.1절, 2.6.1항).
// 사용법: node tests/checks/outsider-deploy.mjs 만들기 | 확인 | 지우기
//   만들기·지우기: 시작 전 시험 대회 「[시험] 외부인 확인」 하나를 secret 키로 만들고 지운다.
//   확인: 쿠키 없이 첫 화면과 그 대회 화면을 요청해 상태, 이동 위치, contest-link, build-sha를 출력한다.
// 키와 사용자 번호는 출력하지 않는다. 마감 뒤에는 만들기와 지우기를 돌리지 않는다.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const 앱주소 = "https://quiz-contest-two.vercel.app";
const 제목 = "[시험] 외부인 확인";
const 환경 = parseEnv(readFileSync(".env.local", "utf8"));
const 머리 = { apikey: 환경.SUPABASE_SECRET_KEY, "Content-Type": "application/json" };
const db = async (경로, 본문) => {
  const 응답 = await fetch(`${환경.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${경로}`, {
    method: 본문 ? "POST" : "GET",
    headers: 머리,
    body: 본문 ? JSON.stringify(본문) : undefined,
  });
  const 글 = await 응답.text();
  if (!응답.ok) throw new Error(`DB 요청 실패 ${응답.status}`);
  return 글 ? JSON.parse(글) : null;
};

const 출제자 = (await db(`qz_profiles?select=user_id&display_name=eq.${encodeURIComponent("출제자1")}`))[0].user_id;
const 있는것 = await db(`qz_contests?select=id&title=eq.${encodeURIComponent(제목)}`);
const 동작 = process.argv[2];

if (동작 === "만들기") {
  const 번호 =
    있는것[0]?.id ??
    (await db("rpc/qz_create_contest", {
      p_setter: 출제자,
      p_title: 제목,
      p_starts: "2026-12-25T09:00:00+09:00",
      p_ends: "2026-12-25T09:30:00+09:00",
    }));
  console.log(`대회 화면: ${앱주소}/contests/${번호}`);
} else if (동작 === "지우기") {
  for (const 대회 of 있는것) await db("rpc/qz_delete_contest", { p_setter: 출제자, p_contest: 대회.id });
  console.log(`지운 시험 대회 ${있는것.length}개`);
} else if (동작 === "확인") {
  if (!있는것[0]) throw new Error("시험 대회가 없습니다. 먼저 만들기를 돌리세요.");
  for (const 경로 of ["/", `/contests/${있는것[0].id}`]) {
    const 응답 = await fetch(`${앱주소}${경로}`, { redirect: "manual" });
    const 글 = await 응답.text();
    console.log(
      JSON.stringify({
        요청: `GET ${경로} (쿠키 없음)`,
        상태: 응답.status,
        이동: 응답.headers.get("location") ?? "(없음)",
        contest_link_수: (글.match(/data-testid="contest-link"/g) ?? []).length,
        시험대회_제목_있음: 글.includes(제목),
        로그인칸_있음: 글.includes('data-testid="login-submit"'),
        build_sha: 글.match(/data-testid="build-sha">([^<]*)</)?.[1] ?? "(없음)",
      }),
    );
  }
} else {
  throw new Error("사용법: 만들기 | 확인 | 지우기");
}
