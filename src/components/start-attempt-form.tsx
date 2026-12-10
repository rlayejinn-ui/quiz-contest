"use client";
// 응시 시작 단추(`start-attempt`). 폼의 action으로 두어 화면 코드가 준비되기 전에 눌러도 요청이 사라지지 않는다.
// 막힘이면 화면의 하나뿐인 `result`에 보인다. 이어 푸는 링크에는 이 표지를 붙이지 않는다(공고 2.6.6항).
import { useActionState, useEffect } from "react";
import { 응시시작 } from "@/app/contests/attempt-actions";
import { useResult } from "@/components/result";
import { 표지 } from "@/lib/testids";

export function StartAttemptForm({ contestId }: { contestId: string }) {
  const 정하기 = useResult();
  const [상태, 실행, 처리중] = useActionState(응시시작, { 문구: "", 성공: false });

  useEffect(() => {
    if (상태.문구) 정하기(상태.문구);
  }, [상태, 정하기]);

  return (
    <form action={실행}>
      <input type="hidden" name="contest_id" value={contestId} />
      <p>응시를 시작하면 5분 안에 제출해야 합니다. 응시는 한 번만 할 수 있습니다.</p>
      <button type="submit" disabled={처리중} data-testid={표지.응시시작}>
        응시 시작
      </button>
    </form>
  );
}
