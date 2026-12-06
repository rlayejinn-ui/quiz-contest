// secret 키 클라이언트. 이 파일에서만 만든다(DESIGN 4.2절).
// 클라이언트 컴포넌트가 가져오면 빌드가 실패하도록 server-only를 붙인다.
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function 관리자클라이언트만들기() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    // 서버가 요청마다 새로 만들어 쓰므로 세션을 저장하거나 갱신하지 않는다.
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
