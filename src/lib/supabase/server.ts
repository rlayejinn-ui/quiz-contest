// 서버 코드용 SSR 클라이언트. publishable 키로 로그인 쿠키를 읽고 쓴다(DESIGN 8.2절).
// 데이터 조회와 변경에는 쓰지 않는다. 그건 admin.ts의 secret 키 클라이언트가 한다.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function 서버클라이언트만들기() {
  const 쿠키저장소 = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return 쿠키저장소.getAll();
        },
        setAll(쿠키목록) {
          try {
            쿠키목록.forEach(({ name, value, options }) => 쿠키저장소.set(name, value, options));
          } catch {
            // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. 세션 갱신은 proxy.ts가 맡으므로 무시해도 된다.
          }
        },
      },
    },
  );
}
