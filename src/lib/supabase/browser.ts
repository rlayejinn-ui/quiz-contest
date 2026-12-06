// 브라우저용 클라이언트. 깃허브 로그인 시작에만 쓴다(DESIGN 3장).
// publishable 키만 쓰며, qz_ 테이블과 함수는 권한을 회수했으므로 이 키로는 닿지 않는다.
import { createBrowserClient } from "@supabase/ssr";

export function 브라우저클라이언트만들기() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
