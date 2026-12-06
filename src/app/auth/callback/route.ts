// 깃허브 인증 뒤 돌아오는 곳(DESIGN 8.1절). 화면은 없다.
import { NextResponse, type NextRequest } from "next/server";
import { 안전한이동경로 } from "@/lib/redirect";
import { 서버클라이언트만들기 } from "@/lib/supabase/server";

export async function GET(요청: NextRequest) {
  const { searchParams, origin } = new URL(요청.url);
  const 코드 = searchParams.get("code");
  // 같은 사이트 안의 경로만 허용한다(열린 리다이렉트 방지).
  const 이동경로 = 안전한이동경로(searchParams.get("next"));

  if (코드) {
    const supabase = await 서버클라이언트만들기();
    const { error } = await supabase.auth.exchangeCodeForSession(코드);
    if (!error) return NextResponse.redirect(new URL(이동경로, origin));
  }
  return NextResponse.redirect(new URL("/login?error=github", origin));
}
