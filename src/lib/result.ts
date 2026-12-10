// `result` 문구를 만든다(DESIGN 9.5절, 13장). 문구는 제출, 지각, 막힘, 실패 중 하나로 시작하고 `:` 뒤에 설명을 쓴다.
// 공고가 첫 낱말을 정한 것은 이 4가지뿐이다.

export function 막힘(사유: string): string {
  return `막힘: ${사유}`;
}

export function 실패(사유: string): string {
  return `실패: ${사유}`;
}

/** 제출 결과(DESIGN 13장). 지각 여부와 점수는 DB가 정한 값이다. */
export function 제출결과문구({ 점수, 지각 }: { 점수: number; 지각: boolean }): string {
  return 지각 ? "지각: 제한 시간이 지나 0점으로 기록했습니다" : `제출: 점수 ${점수}점`;
}

const 예상못한오류 = "잠시 뒤 다시 시도하세요";
const 데이터베이스막힘접두 = "qz:막힘:";

type 오류모양 = { message?: unknown; code?: unknown } | null | undefined;

// DB 함수가 던진 `qz:막힘:사유` 예외를 「막힘: 사유」로 바꾼다.
// 그 밖의 오류는 SQL, 테이블 이름, 키 같은 상세 내용을 화면에 내지 않는다(DESIGN 13장).
// 상세 원인은 서버 로그에만 남긴다.
export function 데이터베이스오류를문구로(오류: 오류모양): string {
  const 메시지 = typeof 오류?.message === "string" ? 오류.message : "";
  if (메시지.startsWith(데이터베이스막힘접두)) {
    return 막힘(메시지.slice(데이터베이스막힘접두.length).trim());
  }
  console.error("예상하지 못한 데이터베이스 오류", { 코드: 오류?.code, 메시지 });
  return 실패(예상못한오류);
}
