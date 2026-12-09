"use client";
// 자료 폼(DESIGN 9.2절): `source-text`, `source-save`, `ai-draft`.
// 문항 폼과 별개의 폼이라 한쪽을 저장해도 다른 쪽에 입력해 둔 값이 지워지지 않는다.
// `ai-draft`는 이 폼 안에 두어 누른 순간의 `source-text` 값이 함께 넘어가게 한다(DESIGN 10.1절 2번).
import { useRef, useTransition } from "react";
import { AI초안만들기, 자료저장, type 동작결과 } from "@/app/contests/actions";
import { useResult } from "@/components/result";
import { 표지 } from "@/lib/testids";

export function SourceForm({ contestId, initialSource }: { contestId: string; initialSource: string }) {
  const 정하기 = useResult();
  const 폼참조 = useRef<HTMLFormElement>(null);
  const [처리중, 처리시작] = useTransition();

  function 실행(동작: (폼: FormData) => Promise<동작결과>) {
    if (!폼참조.current) return;
    const 폼 = new FormData(폼참조.current);
    처리시작(async () => {
      정하기((await 동작(폼)).문구);
    });
  }

  return (
    <form ref={폼참조} noValidate onSubmit={(이벤트) => 이벤트.preventDefault()}>
      <input type="hidden" name="contest_id" value={contestId} />
      <p>
        <label>
          자료(붙여 넣은 글){" "}
          <textarea name="source" rows={8} cols={70} defaultValue={initialSource} data-testid={표지.자료칸} />
        </label>
      </p>
      <p>
        <button type="button" disabled={처리중} onClick={() => 실행(자료저장)} data-testid={표지.자료저장}>
          자료 저장
        </button>{" "}
        <button type="button" disabled={처리중} onClick={() => 실행(AI초안만들기)} data-testid={표지.AI초안}>
          AI로 문항 초안 만들기
        </button>
      </p>
    </form>
  );
}
