"use client";
// 문항 넣기 폼(DESIGN 9.2절). 손으로 넣는 칸은 AI와 무관하게 항상 쓸 수 있다(PRD FR-19).
// 서버가 거부하면 입력을 그대로 두고, 저장에 성공했을 때만 칸을 비운다.
// 브라우저 기본 검사(required, min, max)는 쓰지 않는다. 입력 확인은 서버와 DB가 하고 `result`에 「막힘」을 보여 준다.
import { useRef, useTransition, type FormEvent } from "react";
import { 문항저장 } from "@/app/contests/actions";
import { useResult } from "@/components/result";
import { 표지 } from "@/lib/testids";

const 선택지표지 = [표지.문항선택지1, 표지.문항선택지2, 표지.문항선택지3, 표지.문항선택지4];

export function QuestionForm({ contestId }: { contestId: string }) {
  const 정하기 = useResult();
  const 폼참조 = useRef<HTMLFormElement>(null);
  const [처리중, 처리시작] = useTransition();

  function 제출(이벤트: FormEvent<HTMLFormElement>) {
    이벤트.preventDefault();
    const 폼요소 = 이벤트.currentTarget;
    const 폼 = new FormData(폼요소);
    처리시작(async () => {
      const 결과 = await 문항저장(폼);
      정하기(결과.문구);
      if (결과.성공) 폼참조.current?.reset();
    });
  }

  return (
    <form ref={폼참조} onSubmit={제출} noValidate>
      <input type="hidden" name="contest_id" value={contestId} />
      <p>
        <label>
          본문 <textarea name="body" rows={3} cols={70} data-testid={표지.문항본문} />
        </label>
      </p>
      {선택지표지.map((이름, 순서) => (
        <p key={이름}>
          <label>
            선택지 {순서 + 1} <input type="text" name={`choice${순서 + 1}`} autoComplete="off" size={60} data-testid={이름} />
          </label>
        </p>
      ))}
      <p>
        <label>
          정답 번호(1~4) <input type="number" name="correct" autoComplete="off" data-testid={표지.문항정답} />
        </label>
      </p>
      <p>
        <label>
          판단 기준(「가장」 같은 최상급 표현이 있을 때: 무엇으로 쟀는지, 언제 기준인지){" "}
          <input type="text" name="criterion" autoComplete="off" size={60} data-testid={표지.문항판단기준} />
        </label>
      </p>
      <p>
        <label>
          근거 문장(자료에서 그대로 따온 문장){" "}
          <textarea name="evidence" rows={2} cols={70} data-testid={표지.문항근거문장} />
        </label>
      </p>
      <p>
        <label>
          근거의 출처(자료를 어디서 가져왔는지){" "}
          <input type="text" name="evidence_source" autoComplete="off" size={60} data-testid={표지.문항근거출처} />
        </label>
      </p>
      <p>
        <button type="submit" disabled={처리중} data-testid={표지.문항저장}>
          문항 저장(초안)
        </button>
      </p>
    </form>
  );
}
