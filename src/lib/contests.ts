// 대회 조회(DESIGN 12장). `qz_` 함수 호출과 열을 명시한 조회만 하고 테이블에 직접 쓰지 않는다(DESIGN 4.2절).
// 출제자만 볼 수 있는 자료와 문항(정답 포함)은 소유를 DB에서 확인한 뒤에만 읽는다.
import "server-only";
import { 관리자클라이언트만들기 } from "@/lib/supabase/admin";
import { 대회요약으로, 문항으로, type 대회요약, type 문항 } from "@/lib/contest-rows";

function 읽기실패(무엇: string, 오류: { code?: string } | null): never {
  // 상세 원인은 서버 로그에만 남기고(코드만) 화면에는 내지 않는다(DESIGN 13장).
  console.error(`${무엇} 조회 실패`, { 코드: 오류?.code });
  throw new Error(`${무엇}을 읽지 못했습니다`);
}

/** 첫 화면의 대회 목록. 단계로 거르지 않고 개수 제한도 두지 않는다(DESIGN 9.4절, 공고 2.6.1항). */
export async function 대회목록읽기(): Promise<대회요약[]> {
  const { data, error } = await 관리자클라이언트만들기().rpc("qz_contests_public");
  if (error) 읽기실패("대회 목록", error);
  return (Array.isArray(data) ? data : []).flatMap((행) => 대회요약으로(행) ?? []);
}

/** 대회 화면의 머리. 없는 대회면 null. 목록과 같은 함수라 단계 계산이 한 곳에 있다. */
export async function 대회읽기(번호: string): Promise<대회요약 | null> {
  const { data, error } = await 관리자클라이언트만들기().rpc("qz_contests_public", { p_contest: 번호 });
  if (error) 읽기실패("대회", error);
  const 행 = Array.isArray(data) ? data[0] : null;
  return 대회요약으로(행);
}

/** 이 사용자가 이 대회의 출제자인가. */
export async function 내대회인가(사용자번호: string, 대회번호: string): Promise<boolean> {
  const { data, error } = await 관리자클라이언트만들기()
    .from("qz_contests")
    .select("id")
    .eq("id", 대회번호)
    .eq("setter_id", 사용자번호)
    .maybeSingle();
  if (error) 읽기실패("대회 소유", error);
  return data !== null;
}

export type 출제자자료 = { 자료: string; 문항들: 문항[] };

/**
 * 출제자 영역에 보이는 자료와 문항(정답, 근거 포함). 이 사용자가 그 대회의 출제자가 아니면 null이다.
 * 소유 확인과 읽기를 같은 함수에 둬서 소유를 확인하지 않고 부르는 일이 없게 한다.
 */
export async function 출제자자료읽기(사용자번호: string, 대회번호: string): Promise<출제자자료 | null> {
  if (!(await 내대회인가(사용자번호, 대회번호))) return null;
  const 관리자 = 관리자클라이언트만들기();

  const { data: 자료행, error: 자료오류 } = await 관리자
    .from("qz_contest_sources")
    .select("source_text")
    .eq("contest_id", 대회번호)
    .maybeSingle();
  if (자료오류) 읽기실패("대회 자료", 자료오류);

  const { data: 문항행들, error: 문항오류 } = await 관리자
    .from("qz_questions")
    .select("id, body, choices, correct_choice, approved, criterion, evidence, evidence_source")
    .eq("contest_id", 대회번호)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (문항오류) 읽기실패("문항", 문항오류);

  return {
    자료: typeof 자료행?.source_text === "string" ? 자료행.source_text : "",
    문항들: (문항행들 ?? []).flatMap((행) => 문항으로(행) ?? []),
  };
}
