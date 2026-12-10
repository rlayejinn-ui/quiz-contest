// 내 답안과 점수(`my-answers`, 공고 2.6.7항). 본문과 정답은 DB가 준 경우(정답 공개 뒤)에만 있다.
// 공개 전의 `my-answer-row` 안에는 정답이나 맞고 틀림에 관한 글을 두지 않는다. 행 안의 안내 글도 넣지 않는다.
import type { 내답안정보 } from "@/lib/attempt-rows";
import { 표지 } from "@/lib/testids";

export function MyAnswers({ answers }: { answers: 내답안정보 }) {
  return (
    <section data-testid={표지.내답안}>
      <h2>내 답안</h2>
      <p>
        내 점수: <span data-testid={표지.내점수}>{answers.점수}</span>점
        {answers.지각 ? " (지각 제출이라 0점입니다)" : ""}
      </p>
      {answers.공개 ? null : <p>문항별 채점 결과는 정답 공개 시각(종료 5분 뒤)부터 보입니다.</p>}
      <ul>
        {answers.행들.map((행) => (
          <li key={행.번호} data-testid={표지.내답안행}>
            <p>문항 {행.번호}</p>
            {행.본문 === null ? null : <p style={{ whiteSpace: "pre-wrap" }}>{행.본문}</p>}
            <p>
              내가 고른 답: <span data-testid={표지.내선택}>{행.선택 ?? "답 없음"}</span>
            </p>
            {행.정답 === null ? null : (
              <p>
                정답: <span data-testid={표지.정답선택}>{행.정답}</span>
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
