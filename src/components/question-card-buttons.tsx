"use client";
// 문항 카드 안의 단추: 초안에는 승인(`question-approve`), 승인한 문항에는 다른 표지의 승인 취소(`question-unapprove`),
// 그리고 삭제. 승인 단추는 누를 수 있게 두고 규칙에 어긋나면 `result`에 「막힘: 사유」를 보여 준다(DESIGN 9.2절).
import { useTransition } from "react";
import { 문항삭제, 문항승인, 문항승인취소, type 동작결과 } from "@/app/contests/actions";
import { useResult } from "@/components/result";
import { 표지 } from "@/lib/testids";

export function QuestionCardButtons({
  contestId,
  questionId,
  approved,
}: {
  contestId: string;
  questionId: string;
  approved: boolean;
}) {
  const 정하기 = useResult();
  const [처리중, 처리시작] = useTransition();

  function 실행(동작: (폼: FormData) => Promise<동작결과>) {
    const 폼 = new FormData();
    폼.set("contest_id", contestId);
    폼.set("question_id", questionId);
    처리시작(async () => {
      정하기((await 동작(폼)).문구);
    });
  }

  return (
    <p>
      {approved ? (
        <button type="button" disabled={처리중} onClick={() => 실행(문항승인취소)} data-testid={표지.문항승인취소}>
          승인 취소
        </button>
      ) : (
        <button type="button" disabled={처리중} onClick={() => 실행(문항승인)} data-testid={표지.문항승인}>
          승인
        </button>
      )}{" "}
      <button type="button" disabled={처리중} onClick={() => 실행(문항삭제)}>
        삭제
      </button>
    </p>
  );
}
