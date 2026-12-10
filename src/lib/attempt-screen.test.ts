import { describe, expect, it, vi } from "vitest";
import { 남은시간글, 답안모으기, 이탈감지기 } from "./attempt-screen";
import { 제출결과문구 } from "./result";

describe("남은시간글", () => {
  it("분:초로 보이고 남은 1초 미만도 올림한다", () => {
    expect(남은시간글(300_000)).toBe("5:00");
    expect(남은시간글(61_000)).toBe("1:01");
    expect(남은시간글(500)).toBe("0:01");
    expect(남은시간글(0)).toBe("0:00");
    expect(남은시간글(-5_000)).toBe("0:00");
  });
});

describe("이탈감지기", () => {
  it("한 번 벗어날 때 흐림과 숨김이 겹쳐도 한 번만 센다", () => {
    const 셈 = vi.fn();
    const 감지 = 이탈감지기(셈);
    감지.벗어남(); // blur
    감지.벗어남(); // visibilitychange(숨김)
    expect(셈).toHaveBeenCalledTimes(1);
  });

  it("화면이 보이고 포커스를 되찾은 뒤의 이탈은 다시 센다", () => {
    const 셈 = vi.fn();
    const 감지 = 이탈감지기(셈);
    감지.벗어남();
    감지.돌아옴(true, false); // 보이기만 하고 포커스는 아직
    감지.벗어남();
    expect(셈).toHaveBeenCalledTimes(1);
    감지.돌아옴(true, true);
    감지.벗어남();
    expect(셈).toHaveBeenCalledTimes(2);
  });
});

describe("답안모으기", () => {
  const 번호 = "11111111-1111-1111-1111-111111111111";

  it("answer: 칸만 모으고 선택지 번호를 숫자로 바꾼다", () => {
    const 폼 = new FormData();
    폼.set("contest_id", 번호);
    폼.set(`answer:${번호}`, "3");
    expect(답안모으기(폼)).toEqual([{ question_id: 번호, choice: 3 }]);
  });

  it("문항 번호나 선택지가 이상하면 null(요청을 거부한다)", () => {
    const 폼1 = new FormData();
    폼1.set("answer:abc", "1");
    expect(답안모으기(폼1)).toBeNull();
    const 폼2 = new FormData();
    폼2.set(`answer:${번호}`, "1.5");
    expect(답안모으기(폼2)).toBeNull();
  });

  it("범위 밖 번호는 그대로 넘겨 DB가 거부하게 한다", () => {
    const 폼 = new FormData();
    폼.set(`answer:${번호}`, "5");
    expect(답안모으기(폼)).toEqual([{ question_id: 번호, choice: 5 }]);
  });
});

describe("제출결과문구", () => {
  it("정시는 「제출」, 지각은 「지각」으로 시작한다", () => {
    expect(제출결과문구({ 점수: 3, 지각: false })).toBe("제출: 점수 3점");
    expect(제출결과문구({ 점수: 0, 지각: true })).toBe("지각: 제한 시간이 지나 0점으로 기록했습니다");
  });
});
