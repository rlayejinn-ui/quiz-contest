"use server";
// 로그인, 로그아웃, 프로필 만들기의 서버 액션(DESIGN 8장).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { 현재사용자 } from "@/lib/auth";
import { 데이터베이스오류를문구로, 막힘, 실패 } from "@/lib/result";
import { 관리자클라이언트만들기 } from "@/lib/supabase/admin";
import { 서버클라이언트만들기 } from "@/lib/supabase/server";

export type 폼상태 = { 문구: string };

const 이메일최대길이 = 254;
const 비밀번호최대길이 = 200;

function 글자로읽기(값: FormDataEntryValue | null): string {
  return typeof 값 === "string" ? 값 : "";
}

export async function 이메일로그인(_이전: 폼상태, 폼: FormData): Promise<폼상태> {
  const 이메일 = 글자로읽기(폼.get("email")).trim();
  const 비밀번호 = 글자로읽기(폼.get("password"));

  if (!이메일 || !비밀번호) return { 문구: 막힘("이메일과 비밀번호를 입력하세요") };
  if (이메일.length > 이메일최대길이 || 비밀번호.length > 비밀번호최대길이) {
    return { 문구: 막힘("입력을 확인하세요(이메일 또는 비밀번호)") };
  }

  const supabase = await 서버클라이언트만들기();
  const { error } = await supabase.auth.signInWithPassword({ email: 이메일, password: 비밀번호 });
  if (error) {
    // 이메일과 비밀번호 중 어느 쪽이 틀렸는지 알려 주지 않는다(DESIGN 8.1절).
    return { 문구: 실패("이메일이나 비밀번호가 맞지 않습니다") };
  }
  redirect("/");
}

export async function 로그아웃() {
  const supabase = await 서버클라이언트만들기();
  await supabase.auth.signOut();
  redirect("/");
}

export async function 프로필만들기(_이전: 폼상태, 폼: FormData): Promise<폼상태> {
  // 사용자 번호는 세션에서만 얻는다.
  const 사용자 = await 현재사용자();
  if (!사용자) return { 문구: 막힘("로그인이 필요합니다") };

  const 역할 = 글자로읽기(폼.get("role"));
  const 이름 = 글자로읽기(폼.get("display_name")).trim();
  if (역할 !== "setter" && 역할 !== "player") return { 문구: 막힘("입력을 확인하세요(역할)") };
  if (이름.length < 1 || 이름.length > 20) return { 문구: 막힘("입력을 확인하세요(표시 이름은 1~20자)") };

  // 이미 프로필이 있으면 DB 함수가 거부하므로 역할을 다시 고를 수 없다.
  const { error } = await 관리자클라이언트만들기().rpc("qz_create_profile", {
    p_user: 사용자.번호,
    p_name: 이름,
    p_role: 역할,
  });
  if (error) return { 문구: 데이터베이스오류를문구로(error) };
  // 위쪽 안내(공통 레이아웃)의 표시 이름과 역할이 바뀌었다. 이 액션은 쿠키를 쓰지 않아 redirect만으로는
  // 레이아웃이 다시 그려지지 않으므로 먼저 다시 그리게 한다(DESIGN 9.4절).
  revalidatePath("/", "layout");
  redirect("/");
}
