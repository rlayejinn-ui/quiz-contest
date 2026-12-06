// 로그인 뒤 이동할 곳(`next`)을 검사한다(DESIGN 8.1절, 열린 리다이렉트 방지).
// 같은 사이트 안의 경로만 허용한다. `/`로 시작하고 `//`나 `/\`로 시작하지 않아야 한다.
export function 안전한이동경로(값: string | null | undefined, 기본값 = "/"): string {
  if (typeof 값 !== "string") return 기본값;
  if (!값.startsWith("/")) return 기본값;
  if (값.startsWith("//") || 값.startsWith("/\\")) return 기본값;
  // 줄바꿈, 탭 같은 제어 문자와 역슬래시가 있으면 브라우저가 다르게 읽을 수 있어 거부한다.
  if (/[\u0000-\u001f\u007f\\]/.test(값)) return 기본값;
  return 값;
}
