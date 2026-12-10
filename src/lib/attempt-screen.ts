// 응시 화면의 순수 함수(DESIGN 9.3절, 11장). 판정은 하지 않는다. 지각 여부는 DB가 정한다.
import { 식별자로읽기, 정수로읽기 } from "./form";

/** 남은 시간을 「분:초」로 보인다. 1초 미만이 남으면 0:01이다. */
export function 남은시간글(밀리초: number): string {
  const 초 = Math.max(0, Math.ceil(밀리초 / 1000));
  return `${Math.floor(초 / 60)}:${String(초 % 60).padStart(2, "0")}`;
}

/**
 * 화면 이탈을 한 번씩 센다. 다른 창으로 옮길 때 창의 흐림(blur)과 화면 숨김(visibilitychange)이 겹쳐도 한 번이다.
 * 화면이 보이고 포커스를 되찾아야 다음 이탈을 센다.
 */
export function 이탈감지기(이탈했을때: () => void) {
  let 이탈중 = false;
  return {
    벗어남() {
      if (이탈중) return;
      이탈중 = true;
      이탈했을때();
    },
    돌아옴(보임: boolean, 포커스: boolean) {
      if (보임 && 포커스) 이탈중 = false;
    },
  };
}

/** 이탈 신호를 받고 기록을 보내기까지 기다리는 시간(밀리초). 새로 고침이면 그 전에 문서가 내려가 보내지 않는다. */
export const 이탈보냄지연 = 500;

export const 답칸접두 = "answer:";

export type 답 = { question_id: string; choice: number };

/** 폼의 `answer:<문항 번호>` 칸을 모은다. 모양이 이상하면 null. 선택지의 범위(1~4)는 DB가 판정한다. */
export function 답안모으기(폼: FormData): 답[] | null {
  const 답들: 답[] = [];
  for (const [이름, 값] of 폼.entries()) {
    if (!이름.startsWith(답칸접두)) continue;
    const 문항번호 = 식별자로읽기(이름.slice(답칸접두.length));
    const 선택 = 정수로읽기(값);
    if (!문항번호 || 선택 === null) return null;
    답들.push({ question_id: 문항번호, choice: 선택 });
  }
  return 답들;
}
