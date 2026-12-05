// 승인 조건 검사에 쓰는 정규화(PRD D12, DESIGN 5.3절).
// DB의 qz_normalize(text)와 같은 규칙이어야 한다. 규칙을 바꾸면 SQL과 함께 바꾼다.

// DESIGN 5.3절 1번이 정한 최상급 표현 6가지.
export const 최상급표현목록 = ["가장", "최초", "최고", "제일", "최대", "최소"] as const;

/** 앞뒤 공백을 자르고, 연속 공백(줄바꿈과 탭 포함)을 공백 하나로 접는다. */
export function 정규화(글: string): string {
  return 글.trim().replace(/\s+/g, " ");
}

/** 정규화한 근거 문장이 정규화한 자료 안에 그대로 들어 있는가. 근거 문장이 비면 거짓이다. */
export function 근거문장이자료에있는가(근거문장: string, 자료: string): boolean {
  const 근거 = 정규화(근거문장);
  if (근거 === "") return false;
  return 정규화(자료).includes(근거);
}

/** 정규화한 선택지가 모두 서로 다른가. */
export function 선택지가서로다른가(선택지들: readonly string[]): boolean {
  const 정규화한것 = 선택지들.map(정규화);
  return new Set(정규화한것).size === 정규화한것.length;
}

/** 본문이나 선택지에 최상급 표현이 하나라도 있는가. */
export function 최상급표현이있는가(글들: readonly string[]): boolean {
  return 글들.some((글) => 최상급표현목록.some((표현) => 글.includes(표현)));
}

/** 판단 기준이 공백만이 아닌 글인가. */
export function 판단기준이있는가(판단기준: string | null | undefined): boolean {
  return 판단기준 != null && 정규화(판단기준) !== "";
}
