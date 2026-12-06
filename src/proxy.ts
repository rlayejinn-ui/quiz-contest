// 세션 갱신만 한다(DESIGN 8.2절). 접근 판정은 여기서 하지 않고 각 서버 코드가 한다.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(요청: NextRequest) {
  let 응답 = NextResponse.next({ request: 요청 });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return 요청.cookies.getAll();
        },
        setAll(쿠키목록) {
          쿠키목록.forEach(({ name, value }) => 요청.cookies.set(name, value));
          응답 = NextResponse.next({ request: 요청 });
          쿠키목록.forEach(({ name, value, options }) => 응답.cookies.set(name, value, options));
        },
      },
    },
  );

  // 만료가 가까운 세션이면 여기서 갱신하고 새 쿠키를 응답에 싣는다.
  await supabase.auth.getClaims();

  return 응답;
}

export const config = {
  // 정적 파일과 이미지는 건너뛴다.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
