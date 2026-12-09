"use client";
// 화면을 그리다 오류가 나면 보이는 화면(DESIGN 13장). Next.js 16에서는 다시 시도 함수의 이름이 `retry`다.
// 오류의 상세 내용은 화면에 내지 않는다.
import { 표지 } from "@/lib/testids";

export default function 오류화면({ retry }: { error: Error; retry: () => void }) {
  return (
    <main>
      <h1>문제가 생겼습니다</h1>
      <p role="status" data-testid={표지.결과}>
        실패: 잠시 뒤 다시 시도하세요
      </p>
      <p>
        <button type="button" onClick={() => retry()}>
          다시 시도
        </button>
      </p>
    </main>
  );
}
