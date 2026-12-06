// 로그인 칸만 있는 화면(첫 화면과 같은 컴포넌트, DESIGN 9.1절).
import { redirect } from "next/navigation";
import { LoginPanel } from "@/components/login-panel";
import { 현재사용자 } from "@/lib/auth";

export default async function 로그인화면({ searchParams }: PageProps<"/login">) {
  const 사용자 = await 현재사용자();
  if (사용자) redirect("/");

  const { error: 오류 } = await searchParams;
  // 콜백이 돌려보낼 때 붙이는 값. 정해진 값 하나만 문구로 바꾸고 나머지는 무시한다.
  const 처음문구 = 오류 === "github" ? "실패: 깃허브 로그인에 실패했습니다. 다시 시도하세요" : "";

  return (
    <main>
      <h1>로그인</h1>
      <LoginPanel 처음문구={처음문구} />
    </main>
  );
}
