"use server";
// 응시의 서버 액션(DESIGN 3장, 5.5절, 11장). 순서: ① getUser()로 로그인 확인 ② 역할 확인 ③ 입력 형식 확인 ④ DB 함수 호출.
// 응시 가능, 제한 시간, 지각은 DB 함수가 now()로 판정한다. 브라우저가 보낸 시각, 점수, 사용자 번호는 쓰지 않는다.
// 제출과 이탈 기록은 화면을 다시 그리지 않는다. 응시 화면의 문항과 고른 답이 그대로 남아야 한다.
import { redirect } from "next/navigation";
import type { 동작결과 } from "@/app/contests/actions";
import { 원래번호로 } from "@/lib/attempt-rows";
import { 답안모으기 } from "@/lib/attempt-screen";
import { 응시대회읽기, 응시화면읽기 } from "@/lib/attempts";
import { 현재사용자 } from "@/lib/auth";
import { 식별자로읽기 } from "@/lib/form";
import { 데이터베이스오류를문구로, 막힘, 실패, 제출결과문구 } from "@/lib/result";
import { 관리자클라이언트만들기 } from "@/lib/supabase/admin";

type 응시자 = { 번호: string };

async function 응시자확인(): Promise<응시자 | { 거절: 동작결과 }> {
  const 거절 = (사유: string) => ({ 거절: { 문구: 막힘(사유), 성공: false } });
  const 사용자 = await 현재사용자();
  if (!사용자) return 거절("로그인이 필요합니다");
  if (!사용자.프로필) return 거절("프로필을 먼저 만드세요");
  if (사용자.프로필.역할 !== "player") return 거절("응시자만 응시할 수 있습니다");
  return { 번호: 사용자.번호 };
}

/** 응시 시작(`start-attempt`). 성공하거나 이미 시작한 응시가 있으면 응시 화면으로 간다. */
export async function 응시시작(_이전: 동작결과, 폼: FormData): Promise<동작결과> {
  const 확인 = await 응시자확인();
  if ("거절" in 확인) return 확인.거절;
  const 대회 = 식별자로읽기(폼.get("contest_id"));
  if (!대회) return { 문구: 막힘("입력을 확인하세요(대회)"), 성공: false };

  const { error } = await 관리자클라이언트만들기().rpc("qz_start_attempt", { p_player: 확인.번호, p_contest: 대회 });
  if (error) return { 문구: 데이터베이스오류를문구로(error), 성공: false };
  redirect(`/contests/${대회}/attempt`);
}

/** 답안 제출(`submit-answers`). 제한 시간이 지나도 접수하며, 지각 여부는 DB가 정한다. */
export async function 답안제출(폼: FormData): Promise<동작결과> {
  const 확인 = await 응시자확인();
  if ("거절" in 확인) return 확인.거절;
  const 응시번호 = 식별자로읽기(폼.get("attempt_id"));
  const 답들 = 답안모으기(폼);
  if (!응시번호 || !답들) return { 문구: 막힘("입력을 확인하세요(답안)"), 성공: false };

  // 브라우저가 보낸 값은 화면 위치다. 내 응시의 섞기 결과로 원래 번호를 되돌린다(DESIGN 9.3절).
  // 내 응시가 아니거나 이미 냈으면 빈 답을 넘겨 DB가 「막힘」의 이유를 말하게 한다.
  const 대회 = await 응시대회읽기(확인.번호, 응시번호);
  const 응시 = 대회 ? await 응시화면읽기(확인.번호, 대회) : null;
  const 원래답들 = !응시 || 응시.제출 ? [] : 원래번호로(답들, 응시.문항들);
  if (!원래답들) return { 문구: 막힘("입력을 확인하세요(답안)"), 성공: false };

  const { data, error } = await 관리자클라이언트만들기().rpc("qz_submit_attempt", {
    p_player: 확인.번호,
    p_attempt: 응시번호,
    p_answers: 원래답들,
  });
  if (error) return { 문구: 데이터베이스오류를문구로(error), 성공: false };

  const 결과 = data as { late?: unknown; score?: unknown } | null;
  if (typeof 결과?.late !== "boolean" || typeof 결과.score !== "number") {
    return { 문구: 실패("잠시 뒤 다시 시도하세요"), 성공: false };
  }
  return { 문구: 제출결과문구({ 점수: 결과.score, 지각: 결과.late }), 성공: true };
}

/** 화면 이탈 1회를 기록하고 새 횟수를 돌려준다. 기록하지 못하면 null. */
export async function 이탈기록(응시번호: string): Promise<number | null> {
  const 확인 = await 응시자확인();
  if ("거절" in 확인) return null;
  const 번호 = 식별자로읽기(응시번호);
  if (!번호) return null;

  const { data, error } = await 관리자클라이언트만들기().rpc("qz_record_leave", {
    p_player: 확인.번호,
    p_attempt: 번호,
  });
  if (error) {
    console.error("화면 이탈 기록 실패", { 코드: error.code });
    return null;
  }
  return typeof data === "number" ? data : null;
}
