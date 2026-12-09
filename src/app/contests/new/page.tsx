// 대회 만들기 화면(DESIGN 9.2절). 출제자만 쓴다.
import { redirect } from "next/navigation";
import { ContestNewForm } from "@/components/contest-new-form";
import { 현재사용자 } from "@/lib/auth";

export default async function 대회만들기화면() {
  const 사용자 = await 현재사용자();
  if (!사용자) redirect("/login");
  if (!사용자.프로필) redirect("/profile/setup");

  return (
    <main>
      <h1>대회 만들기</h1>
      {사용자.프로필.역할 === "setter" ? (
        <ContestNewForm />
      ) : (
        <p>대회는 출제자만 만들 수 있습니다. 첫 화면으로 돌아가 대회 목록에서 응시할 대회를 고르세요.</p>
      )}
    </main>
  );
}
