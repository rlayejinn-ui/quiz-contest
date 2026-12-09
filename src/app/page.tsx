// 첫 화면. 로그아웃 상태에서는 로그인 칸을, 로그인 상태에서는 대회 목록을 보여 준다(DESIGN 9.1절, 9.4절).
// 목록은 단계로 거르지 않고 개수 제한도 두지 않는다. 이메일과 사용자 번호는 싣지 않는다.
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginPanel } from "@/components/login-panel";
import { 현재사용자 } from "@/lib/auth";
import { 단계안내 } from "@/lib/contest-rows";
import { 대회목록읽기 } from "@/lib/contests";
import { 표지 } from "@/lib/testids";
import { 한국시각으로표시 } from "@/lib/time";

export default async function 첫화면() {
  const 사용자 = await 현재사용자();
  // 프로필이 없으면 역할 선택 화면으로 보낸다(DESIGN 8.3절).
  if (사용자 && !사용자.프로필) redirect("/profile/setup");

  const 대회들 = 사용자 ? await 대회목록읽기() : [];

  return (
    <main>
      <h1>공정한 온라인 퀴즈 대회</h1>
      {사용자 ? (
        <>
          {사용자.프로필?.역할 === "setter" ? (
            <p>
              <Link href="/contests/new" data-testid={표지.대회개최}>
                대회 만들기
              </Link>
            </p>
          ) : null}
          <h2>대회 목록</h2>
          {대회들.length === 0 ? (
            <p>아직 열린 대회가 없습니다.</p>
          ) : (
            <ul>
              {대회들.map((대회) => (
                <li key={대회.번호}>
                  <Link href={`/contests/${대회.번호}`} data-testid={표지.대회링크}>
                    {대회.제목}
                  </Link>{" "}
                  — {단계안내[대회.단계]}, {한국시각으로표시(대회.시작)} ~ {한국시각으로표시(대회.종료)}, 출제자{" "}
                  {대회.출제자이름}, 승인 문항 {대회.승인문항수}개
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          <p>
            출제자는 「대회 만들기 → 자료 넣기 → 문항 넣기 → 승인하기」, 응시자는 「대회 고르기 → 응시하기 → 제출하기 →
            순위표 보기」 순서로 씁니다.
          </p>
          <LoginPanel />
        </>
      )}
    </main>
  );
}
