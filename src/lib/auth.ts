// 로그인한 사용자와 역할을 얻는다(DESIGN 3장의 1~2번).
// 사용자 번호는 세션에서만 얻는다. 요청 본문이 보낸 번호는 쓰지 않는다.
import "server-only";
import { cache } from "react";
import { 관리자클라이언트만들기 } from "@/lib/supabase/admin";
import { 서버클라이언트만들기 } from "@/lib/supabase/server";

export type 역할 = "setter" | "player";
export type 프로필 = { 표시이름: string; 역할: 역할 };
export type 현재사용자정보 = { 번호: string; 프로필: 프로필 | null };

export const 역할이름: Record<역할, string> = { setter: "출제자", player: "응시자" };

// 같은 요청 안에서 여러 번 불러도 Auth 서버에는 한 번만 확인한다.
// 쿠키 속 값을 그대로 믿지 않고 getUser()로 Auth 서버에 확인한다.
// 이메일은 가져와도 돌려주지 않는다(응답과 화면에 싣지 않으려는 것).
export const 현재사용자 = cache(async (): Promise<현재사용자정보 | null> => {
  const supabase = await 서버클라이언트만들기();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const 번호 = data.user.id;
  const 관리자 = 관리자클라이언트만들기();
  // 열을 명시해서 읽는다(select * 금지).
  const { data: 행, error: 조회오류 } = await 관리자
    .from("qz_profiles")
    .select("display_name, role")
    .eq("user_id", 번호)
    .maybeSingle();
  if (조회오류) {
    console.error("프로필 조회 실패", { 코드: 조회오류.code });
    throw new Error("프로필을 읽지 못했습니다");
  }

  if (!행) return { 번호, 프로필: null };
  const 읽은역할 = 행.role === "setter" || 행.role === "player" ? 행.role : null;
  if (!읽은역할) return { 번호, 프로필: null };
  return { 번호, 프로필: { 표시이름: String(행.display_name), 역할: 읽은역할 } };
});
