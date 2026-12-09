// 폼 값을 읽는 순수 함수(서버 액션이 쓴다). 형식 검사만 하고 규칙 판정은 DB 함수가 한다(DESIGN 3장).

/** FormData 값이 글자일 때만 글자로 돌려준다. 파일이나 없는 값은 빈 글자. */
export function 글자로읽기(값: FormDataEntryValue | null | undefined): string {
  return typeof 값 === "string" ? 값 : "";
}

const 식별자형식 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** uuid 모양의 글자만 돌려준다. 아니면 null(DB에 엉뚱한 글자를 보내 형 변환 오류가 나지 않게 한다). */
export function 식별자로읽기(값: FormDataEntryValue | null | undefined): string | null {
  const 글 = 글자로읽기(값).trim();
  return 식별자형식.test(글) ? 글 : null;
}

/** 10진 정수 글자만 숫자로 돌려준다. 빈 글자, 소수, 지수 표기, 글자가 섞인 값은 null. */
export function 정수로읽기(값: FormDataEntryValue | null | undefined): number | null {
  const 글 = 글자로읽기(값).trim();
  if (!/^[+-]?\d+$/.test(글)) return null;
  const 수 = Number(글);
  return Number.isSafeInteger(수) ? 수 : null;
}
