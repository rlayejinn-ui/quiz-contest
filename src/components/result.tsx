"use client";
// [컴포넌트와 훅 이름은 React 규칙(use로 시작하고 대문자가 이어짐)이라 영문이다]
// 한 화면의 `result`는 하나만 둔다(DESIGN 9.5절). 화면 안의 여러 폼이 이 맥락으로 같은 `result`를 갱신한다.
import { createContext, useContext, useState, type ReactNode } from "react";
import { 표지 } from "@/lib/testids";

type 결과맥락값 = { 문구: string; 정하기: (문구: string) => void };

const 결과맥락 = createContext<결과맥락값 | null>(null);

/** `처음`은 화면을 열 때부터 보일 문구다(이미 낸 응시의 제출 결과). */
export function ResultProvider({ children, 처음 = "" }: { children: ReactNode; 처음?: string }) {
  const [문구, 정하기] = useState(처음);
  return <결과맥락.Provider value={{ 문구, 정하기 }}>{children}</결과맥락.Provider>;
}

/** 화면에 하나뿐인 `result` 요소. ResultProvider 안쪽에 한 번만 둔다. */
export function ResultText() {
  const 맥락 = useContext(결과맥락);
  return (
    <p role="status" data-testid={표지.결과}>
      {맥락?.문구 ?? ""}
    </p>
  );
}

export function useResult() {
  const 맥락 = useContext(결과맥락);
  if (!맥락) throw new Error("ResultProvider 안에서만 쓸 수 있습니다");
  return 맥락.정하기;
}
