// 응시, 내 답안, 순위표, 응시 목록의 조회(DESIGN 5.4절). 읽기만 한다.
// 사용자 번호는 호출하는 쪽이 세션에서 얻은 값이어야 한다. 정답을 내보낼지는 DB 함수가 now()로 정한다.
import "server-only";
import {
  내답안으로,
  순위행으로,
  응시목록행으로,
  응시화면으로,
  type 내답안정보,
  type 순위행,
  type 응시목록행,
  type 응시화면정보,
} from "@/lib/attempt-rows";
import { 관리자클라이언트만들기 } from "@/lib/supabase/admin";

function 읽기실패(무엇: string, 오류: { code?: string } | null): never {
  // 상세 원인은 서버 로그에만 남기고(코드만) 화면에는 내지 않는다(DESIGN 13장).
  console.error(`${무엇} 조회 실패`, { 코드: 오류?.code });
  throw new Error(`${무엇}을 읽지 못했습니다`);
}

export type 내응시상태 = "없음" | "응시중" | "제출";

/** 대회 화면의 응시 영역이 무엇을 보일지 정한다. */
export async function 내응시상태읽기(사용자번호: string, 대회번호: string): Promise<내응시상태> {
  const { data, error } = await 관리자클라이언트만들기()
    .from("qz_attempts")
    .select("submitted_at")
    .eq("contest_id", 대회번호)
    .eq("player_id", 사용자번호)
    .maybeSingle();
  if (error) 읽기실패("응시 상태", error);
  if (!data) return "없음";
  return data.submitted_at === null ? "응시중" : "제출";
}

/** 내 응시가 속한 대회 번호. 내 응시가 아니면 null. */
export async function 응시대회읽기(사용자번호: string, 응시번호: string): Promise<string | null> {
  const { data, error } = await 관리자클라이언트만들기()
    .from("qz_attempts")
    .select("contest_id")
    .eq("id", 응시번호)
    .eq("player_id", 사용자번호)
    .maybeSingle();
  if (error) 읽기실패("응시", error);
  return typeof data?.contest_id === "string" ? data.contest_id : null;
}

/** 응시 화면. 내 응시가 없으면 null. */
export async function 응시화면읽기(사용자번호: string, 대회번호: string): Promise<응시화면정보 | null> {
  const { data, error } = await 관리자클라이언트만들기().rpc("qz_attempt_view", {
    p_player: 사용자번호,
    p_contest: 대회번호,
  });
  if (error) 읽기실패("응시 화면", error);
  if (data === null) return null;
  return 응시화면으로(data) ?? 읽기실패("응시 화면", null);
}

/** 내 점수와 문항별 행. 제출 전이면 null. */
export async function 내답안읽기(사용자번호: string, 대회번호: string): Promise<내답안정보 | null> {
  const { data, error } = await 관리자클라이언트만들기().rpc("qz_my_answers", {
    p_player: 사용자번호,
    p_contest: 대회번호,
  });
  if (error) 읽기실패("내 답안", error);
  return 내답안으로(data);
}

/** 순위표. 외부인에게도 보인다(공고 2.6.1항). */
export async function 순위표읽기(대회번호: string): Promise<순위행[]> {
  const { data, error } = await 관리자클라이언트만들기().rpc("qz_leaderboard", { p_contest: 대회번호 });
  if (error) 읽기실패("순위표", error);
  return (Array.isArray(data) ? data : []).flatMap((행) => 순위행으로(행) ?? []);
}

/** 출제자의 응시 목록. 소유는 DB 함수가 확인한다. */
export async function 응시목록읽기(출제자번호: string, 대회번호: string): Promise<응시목록행[]> {
  const { data, error } = await 관리자클라이언트만들기().rpc("qz_setter_attempts", {
    p_setter: 출제자번호,
    p_contest: 대회번호,
  });
  if (error) 읽기실패("응시 목록", error);
  return (Array.isArray(data) ? data : []).flatMap((행) => 응시목록행으로(행) ?? []);
}
