// 한국 시각 읽기와 표시(DESIGN 7장).
// 서버 프로세스의 시간대 설정(TZ)에 의존하지 않도록 Date.UTC로만 계산한다.
// 응시 가능, 제한 시간, 정답 공개 같은 판정은 여기서 하지 않고 DB의 now()로만 한다.

const 한국시각오프셋분 = 9 * 60;

// YYYY-MM-DDTHH:mm, YYYY-MM-DDTHH:mm:ss(.fff), 뒤에 Z 또는 +HH:mm 오프셋이 붙을 수 있다.
const 시각형식 =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/;

function 오프셋을분으로(오프셋: string | undefined): number | null {
  // 오프셋이 없으면 한국 시각으로 읽는다(datetime-local 입력).
  if (오프셋 === undefined) return 한국시각오프셋분;
  if (오프셋 === "Z") return 0;
  const 부호 = 오프셋[0] === "-" ? -1 : 1;
  const 시 = Number(오프셋.slice(1, 3));
  const 분 = Number(오프셋.slice(4, 6));
  if (시 > 23 || 분 > 59) return null;
  return 부호 * (시 * 60 + 분);
}

/**
 * 시각 문자열을 읽어 Date로 돌려준다. 형식이 틀리거나 없는 날짜(2월 30일 등)면 null.
 * 오프셋이 없는 값은 한국 시각(+09:00)으로 읽고, 있는 값은 그 오프셋을 따른다.
 */
export function 한국시각으로읽기(값: string): Date | null {
  const 맞음 = 시각형식.exec(값.trim());
  if (!맞음) return null;

  const [, 연문, 월문, 일문, 시문, 분문, 초문, 밀리문, 오프셋문] = 맞음;
  const 연 = Number(연문);
  const 월 = Number(월문);
  const 일 = Number(일문);
  const 시 = Number(시문);
  const 분 = Number(분문);
  const 초 = 초문 === undefined ? 0 : Number(초문);
  const 밀리 = 밀리문 === undefined ? 0 : Number(밀리문.padEnd(3, "0"));

  if (월 < 1 || 월 > 12 || 시 > 23 || 분 > 59 || 초 > 59) return null;

  const 오프셋분 = 오프셋을분으로(오프셋문);
  if (오프셋분 === null) return null;

  // 없는 날짜는 Date.UTC가 다음 달로 넘기므로, 다시 꺼내 같은지 확인해 거른다.
  const 현지시각 = new Date(Date.UTC(연, 월 - 1, 일, 시, 분, 초, 밀리));
  if (
    현지시각.getUTCFullYear() !== 연 ||
    현지시각.getUTCMonth() !== 월 - 1 ||
    현지시각.getUTCDate() !== 일
  ) {
    return null;
  }

  return new Date(현지시각.getTime() - 오프셋분 * 60_000);
}

const 한국시각형식 = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 화면에 보여 줄 한국 시각. 예: 2027-01-15 09:00 */
export function 한국시각으로표시(시각: Date): string {
  const 조각 = Object.fromEntries(
    한국시각형식.formatToParts(시각).map((부분) => [부분.type, 부분.value]),
  );
  return `${조각.year}-${조각.month}-${조각.day} ${조각.hour}:${조각.minute}`;
}
