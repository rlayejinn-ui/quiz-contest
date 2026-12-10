// 순위표(공고 2.3절 4번, 2.6.8항). 순위, 이름, 점수, 걸린 시간만 보인다. 숫자 칸에는 숫자만 쓴다.
import type { 순위행 } from "@/lib/attempt-rows";
import { 표지 } from "@/lib/testids";

export function Leaderboard({ rows }: { rows: 순위행[] }) {
  return (
    <section>
      <h2>순위표</h2>
      {rows.length === 0 ? (
        <p>제한 시간 안에 낸 응시가 아직 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>순위</th>
              <th>이름</th>
              <th>점수</th>
              <th>걸린 시간(초)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((행, 칸) => (
              <tr key={칸} data-testid={표지.순위표행}>
                <td data-testid={표지.순위}>{행.순위}</td>
                <td data-testid={표지.이름}>{행.이름}</td>
                <td data-testid={표지.점수}>{행.점수}</td>
                <td data-testid={표지.걸린시간}>{행.걸린초}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
