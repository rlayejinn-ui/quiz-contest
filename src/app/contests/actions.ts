"use server";
// 대회 개최와 출제의 서버 액션(DESIGN 3장). 모든 액션은 같은 순서를 따른다.
//   ① getUser()로 로그인 확인 ② 역할 확인 ③ 입력 형식 확인 ④ DB 함수 호출(규칙 판정은 DB가 한다) ⑤ result 문구로 바꿔 돌려줌
// 사용자 번호는 세션에서만 얻는다. 폼이 보낸 사용자 번호는 쓰지 않는다.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { 폼상태 } from "@/app/auth/actions";
import { 초안만들기 } from "@/lib/ai";
import { 현재사용자 } from "@/lib/auth";
import { 출제자자료읽기 } from "@/lib/contests";
import { 글자로읽기, 식별자로읽기, 정수로읽기 } from "@/lib/form";
import { 데이터베이스오류를문구로, 막힘, 실패 } from "@/lib/result";
import { 관리자클라이언트만들기 } from "@/lib/supabase/admin";
import { 한국시각으로읽기 } from "@/lib/time";

/** 대회 화면의 폼들이 돌려주는 값. `성공`이면 화면이 입력 칸을 비운다. */
export type 동작결과 = { 문구: string; 성공: boolean };

const 자료최대길이 = 20000;

type 출제자 = { 번호: string };
type 거절 = { 거절: 동작결과 };

function 거절하기(문구: string): 거절 {
  return { 거절: { 문구, 성공: false } };
}

// ①과 ②: 로그인한 출제자인가. DB 함수도 역할과 소유를 다시 확인한다(DESIGN 6장).
async function 출제자확인(): Promise<출제자 | 거절> {
  const 사용자 = await 현재사용자();
  if (!사용자) return 거절하기(막힘("로그인이 필요합니다"));
  if (!사용자.프로필) return 거절하기(막힘("프로필을 먼저 만드세요"));
  if (사용자.프로필.역할 !== "setter") return 거절하기(막힘("출제자만 할 수 있습니다"));
  return { 번호: 사용자.번호 };
}

function 대회번호읽기(폼: FormData): string | null {
  return 식별자로읽기(폼.get("contest_id"));
}

/** 대회 개최. 성공하면 그 대회 화면으로 이동한다. */
export async function 대회개최(_이전: 폼상태, 폼: FormData): Promise<폼상태> {
  const 확인 = await 출제자확인();
  if ("거절" in 확인) return { 문구: 확인.거절.문구 };

  const 제목 = 글자로읽기(폼.get("title"));
  // 시각 칸은 한국 시각으로 읽는다. 두 형식을 모두 받는다(DESIGN 7장, 공고 2.6.10항).
  const 시작 = 한국시각으로읽기(글자로읽기(폼.get("starts")));
  const 종료 = 한국시각으로읽기(글자로읽기(폼.get("ends")));
  if (!시작) return { 문구: 막힘("입력을 확인하세요(시작 시각, 예: 2026-12-15T09:00)") };
  if (!종료) return { 문구: 막힘("입력을 확인하세요(종료 시각, 예: 2026-12-15T09:30)") };

  const { data, error } = await 관리자클라이언트만들기().rpc("qz_create_contest", {
    p_setter: 확인.번호,
    p_title: 제목,
    p_starts: 시작.toISOString(),
    p_ends: 종료.toISOString(),
  });
  if (error) return { 문구: 데이터베이스오류를문구로(error) };
  const 번호 = 식별자로읽기(typeof data === "string" ? data : null);
  if (!번호) return { 문구: 실패("잠시 뒤 다시 시도하세요") };

  revalidatePath("/");
  redirect(`/contests/${번호}`);
}

/** 자료를 따로 저장한다(`source-save`). */
export async function 자료저장(폼: FormData): Promise<동작결과> {
  const 확인 = await 출제자확인();
  if ("거절" in 확인) return 확인.거절;
  const 대회 = 대회번호읽기(폼);
  if (!대회) return { 문구: 막힘("입력을 확인하세요(대회)"), 성공: false };
  const 자료 = 글자로읽기(폼.get("source"));
  if (자료.length > 자료최대길이) {
    return { 문구: 막힘(`자료는 ${자료최대길이}자 이하여야 합니다`), 성공: false };
  }

  const { error } = await 관리자클라이언트만들기().rpc("qz_save_source", {
    p_setter: 확인.번호,
    p_contest: 대회,
    p_source: 자료,
  });
  if (error) return { 문구: 데이터베이스오류를문구로(error), 성공: false };
  revalidatePath(`/contests/${대회}`);
  return { 문구: "자료를 저장했습니다", 성공: true };
}

/** 문항을 저장한다(`question-save`). 저장한 문항은 항상 초안이다. */
export async function 문항저장(폼: FormData): Promise<동작결과> {
  const 확인 = await 출제자확인();
  if ("거절" in 확인) return 확인.거절;
  const 대회 = 대회번호읽기(폼);
  if (!대회) return { 문구: 막힘("입력을 확인하세요(대회)"), 성공: false };
  const 정답 = 정수로읽기(폼.get("correct"));
  if (정답 === null || 정답 < 1 || 정답 > 4) {
    return { 문구: 막힘("입력을 확인하세요(정답 번호는 1~4)"), 성공: false };
  }

  const { error } = await 관리자클라이언트만들기().rpc("qz_save_question", {
    p_setter: 확인.번호,
    p_contest: 대회,
    p_question: null,
    p_body: 글자로읽기(폼.get("body")),
    p_choices: [1, 2, 3, 4].map((번호) => 글자로읽기(폼.get(`choice${번호}`))),
    p_correct: 정답,
    p_criterion: 글자로읽기(폼.get("criterion")),
    p_evidence: 글자로읽기(폼.get("evidence")),
    p_evidence_source: 글자로읽기(폼.get("evidence_source")),
  });
  if (error) return { 문구: 데이터베이스오류를문구로(error), 성공: false };
  revalidatePath(`/contests/${대회}`);
  return { 문구: "초안으로 저장했습니다", 성공: true };
}

/**
 * 초안의 「근거의 출처」를 넣거나 고친다. 다른 칸은 저장된 값 그대로 qz_save_question에 넘긴다.
 * 소유와 시작 전 여부는 그 DB 함수가 확인한다.
 */
export async function 문항출처저장(폼: FormData): Promise<동작결과> {
  const 확인 = await 출제자확인();
  if ("거절" in 확인) return 확인.거절;
  const 대회 = 대회번호읽기(폼);
  const 문항번호 = 식별자로읽기(폼.get("question_id"));
  if (!대회 || !문항번호) return { 문구: 막힘("입력을 확인하세요(문항)"), 성공: false };

  // 남의 대회면 null이 온다(출제자자료읽기가 소유를 확인한다).
  const 자료 = await 출제자자료읽기(확인.번호, 대회);
  const 문항 = 자료?.문항들.find((하나) => 하나.번호 === 문항번호);
  if (!문항) return { 문구: 막힘("문항을 찾을 수 없습니다"), 성공: false };
  // 함수로 고치면 승인이 풀리므로, 승인한 문항은 취소한 뒤에 고친다.
  if (문항.승인) return { 문구: 막힘("승인을 취소한 뒤에 고치세요"), 성공: false };

  const { error } = await 관리자클라이언트만들기().rpc("qz_save_question", {
    p_setter: 확인.번호,
    p_contest: 대회,
    p_question: 문항.번호,
    p_body: 문항.본문,
    p_choices: 문항.선택지,
    p_correct: 문항.정답,
    p_criterion: 문항.판단기준,
    p_evidence: 문항.근거문장,
    p_evidence_source: 글자로읽기(폼.get("evidence_source")),
  });
  if (error) return { 문구: 데이터베이스오류를문구로(error), 성공: false };
  revalidatePath(`/contests/${대회}`);
  return { 문구: "출처를 저장했습니다", 성공: true };
}

async function 승인바꾸기(폼: FormData, 승인: boolean): Promise<동작결과> {
  const 확인 = await 출제자확인();
  if ("거절" in 확인) return 확인.거절;
  const 대회 = 대회번호읽기(폼);
  const 문항 = 식별자로읽기(폼.get("question_id"));
  if (!대회 || !문항) return { 문구: 막힘("입력을 확인하세요(문항)"), 성공: false };

  // 승인 조건 4가지는 DB 함수와 트리거가 판정한다. 어기면 「막힘: 문항 N번: 사유」로 돌아온다.
  const { error } = await 관리자클라이언트만들기().rpc("qz_set_approval", {
    p_setter: 확인.번호,
    p_question: 문항,
    p_approve: 승인,
  });
  if (error) return { 문구: 데이터베이스오류를문구로(error), 성공: false };
  revalidatePath(`/contests/${대회}`);
  return { 문구: 승인 ? "승인했습니다" : "승인을 취소했습니다", 성공: true };
}

/** 초안 승인(`question-approve`). */
export async function 문항승인(폼: FormData): Promise<동작결과> {
  return 승인바꾸기(폼, true);
}

/** 승인 취소(`question-unapprove`). */
export async function 문항승인취소(폼: FormData): Promise<동작결과> {
  return 승인바꾸기(폼, false);
}

/** 문항 삭제. */
export async function 문항삭제(폼: FormData): Promise<동작결과> {
  const 확인 = await 출제자확인();
  if ("거절" in 확인) return 확인.거절;
  const 대회 = 대회번호읽기(폼);
  const 문항 = 식별자로읽기(폼.get("question_id"));
  if (!대회 || !문항) return { 문구: 막힘("입력을 확인하세요(문항)"), 성공: false };

  const { error } = await 관리자클라이언트만들기().rpc("qz_delete_question", {
    p_setter: 확인.번호,
    p_question: 문항,
  });
  if (error) return { 문구: 데이터베이스오류를문구로(error), 성공: false };
  revalidatePath(`/contests/${대회}`);
  return { 문구: "문항을 지웠습니다", 성공: true };
}

const AI실패안내 = "AI 초안을 만들지 못했습니다. 아래 칸에 직접 입력하세요";

/**
 * AI 초안(`ai-draft`, DESIGN 10장). 자료 칸의 현재 값을 저장하고 초안을 만들어 qz_save_question으로 저장한다.
 * 근거의 출처 칸은 AI가 채우지 않는다. 출제자가 직접 채워야 승인할 수 있다.
 */
export async function AI초안만들기(폼: FormData): Promise<동작결과> {
  const 확인 = await 출제자확인();
  if ("거절" in 확인) return 확인.거절;
  const 대회 = 대회번호읽기(폼);
  if (!대회) return { 문구: 막힘("입력을 확인하세요(대회)"), 성공: false };
  const 자료 = 글자로읽기(폼.get("source"));
  if (자료.trim() === "") return { 문구: 막힘("자료를 먼저 넣으세요"), 성공: false };
  if (자료.length > 자료최대길이) {
    return { 문구: 막힘(`자료는 ${자료최대길이}자 이하여야 합니다`), 성공: false };
  }

  const 관리자 = 관리자클라이언트만들기();
  // 소유, 시작 전 여부는 이 DB 함수가 확인한다. 시작한 대회와 남의 대회는 여기서 「막힘」이 되어 AI를 부르지 않는다.
  const { error: 자료오류 } = await 관리자.rpc("qz_save_source", {
    p_setter: 확인.번호,
    p_contest: 대회,
    p_source: 자료,
  });
  if (자료오류) return { 문구: 데이터베이스오류를문구로(자료오류), 성공: false };

  const 결과 = await 초안만들기(자료);
  if (!결과.성공) {
    revalidatePath(`/contests/${대회}`);
    return { 문구: 실패(`${결과.이유}. ${AI실패안내}`), 성공: false };
  }

  let 저장한수 = 0;
  for (const 초안 of 결과.초안들) {
    const { error } = await 관리자.rpc("qz_save_question", {
      p_setter: 확인.번호,
      p_contest: 대회,
      p_question: null,
      p_body: 초안.본문,
      p_choices: 초안.선택지,
      p_correct: 초안.정답,
      p_criterion: 초안.판단기준,
      p_evidence: 초안.근거문장,
      p_evidence_source: "",
    });
    if (!error) 저장한수 += 1;
    else console.error("AI 초안 저장 실패", { 코드: error.code });
  }
  revalidatePath(`/contests/${대회}`);
  if (저장한수 === 0) return { 문구: 실패(AI실패안내), 성공: false };
  const 덧붙임 = 결과.잘림 ? " 자료가 길어 앞부분만 사용했습니다." : "";
  return {
    문구: `초안 ${저장한수}개를 만들었습니다. 근거의 출처를 채운 뒤 승인하세요.${덧붙임}`,
    성공: true,
  };
}
