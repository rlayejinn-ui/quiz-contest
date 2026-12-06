// 첫 화면. 로그아웃 상태에서는 로그인 칸을, 로그인 상태에서는 안내를 보여 준다.
// 대회 목록은 단계 2에서 채운다(DESIGN 9.1절).
import { redirect } from "next/navigation";
import { LoginPanel } from "@/components/login-panel";
import { 현재사용자 } from "@/lib/auth";

export default async function 첫화면() {
  const 사용자 = await 현재사용자();
  // 프로필이 없으면 역할 선택 화면으로 보낸다(DESIGN 8.3절).
  if (사용자 && !사용자.프로필) redirect("/profile/setup");

  return (
    <main>
      <h1>공정한 온라인 퀴즈 대회</h1>
      {사용자 ? (
        <p>대회 목록은 준비 중입니다.</p>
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
