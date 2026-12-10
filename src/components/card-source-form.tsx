"use client";
// 초안 카드 안의 「근거의 출처」 넣기(DESIGN 9.2절). AI 초안은 출처가 비어 있어, 출제자가 여기서 채운 뒤 승인한다.
// 손으로 넣는 칸과 겹치지 않게 `data-testid`는 붙이지 않는다.
import { useState, useTransition } from "react";
import { 문항출처저장 } from "@/app/contests/actions";
import { useResult } from "@/components/result";

export function CardSourceForm({
  contestId,
  questionId,
  initialSource,
}: {
  contestId: string;
  questionId: string;
  initialSource: string;
}) {
  const 정하기 = useResult();
  const [처리중, 처리시작] = useTransition();
  const [출처, 출처정하기] = useState(initialSource);

  return (
    <form
      noValidate
      onSubmit={(이벤트) => {
        이벤트.preventDefault();
        const 폼 = new FormData();
        폼.set("contest_id", contestId);
        폼.set("question_id", questionId);
        폼.set("evidence_source", 출처);
        처리시작(async () => {
          정하기((await 문항출처저장(폼)).문구);
        });
      }}
    >
      <p>
        <label>
          근거의 출처 입력{" "}
          <input type="text" value={출처} onChange={(이벤트) => 출처정하기(이벤트.target.value)} autoComplete="off" size={50} />
        </label>{" "}
        <button type="submit" disabled={처리중}>
          출처 저장
        </button>
      </p>
    </form>
  );
}
