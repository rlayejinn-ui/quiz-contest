// 첫 로그인 뒤 역할과 표시 이름을 고르는 화면(DESIGN 8.3절).
import { redirect } from "next/navigation";
import { ProfileSetupForm } from "@/components/profile-setup-form";
import { 현재사용자 } from "@/lib/auth";

export default async function 프로필설정화면() {
  const 사용자 = await 현재사용자();
  if (!사용자) redirect("/login");
  // 이미 프로필이 있으면 역할을 다시 고를 수 없다.
  if (사용자.프로필) redirect("/");

  return (
    <main>
      <h1>처음 오셨네요</h1>
      <ProfileSetupForm />
    </main>
  );
}
