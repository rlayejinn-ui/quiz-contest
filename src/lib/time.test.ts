import { afterEach, describe, expect, it } from "vitest";
import { 한국시각으로읽기, 한국시각으로표시 } from "./time";

const 원래시간대 = process.env.TZ;

afterEach(() => {
  if (원래시간대 === undefined) delete process.env.TZ;
  else process.env.TZ = 원래시간대;
});

describe("한국시각으로읽기", () => {
  it("datetime-local 형식은 한국 시각으로 읽는다", () => {
    expect(한국시각으로읽기("2027-01-15T09:00")?.toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });

  it("오프셋이 붙은 값은 그 오프셋을 따른다", () => {
    expect(한국시각으로읽기("2027-01-15T09:00:00+09:00")?.toISOString()).toBe("2027-01-15T00:00:00.000Z");
    expect(한국시각으로읽기("2027-01-15T00:00:00Z")?.toISOString()).toBe("2027-01-15T00:00:00.000Z");
    expect(한국시각으로읽기("2027-01-14T19:00:00-05:00")?.toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });

  it("초와 밀리초가 있어도 읽는다", () => {
    expect(한국시각으로읽기("2027-01-15T09:00:30")?.toISOString()).toBe("2027-01-15T00:00:30.000Z");
    expect(한국시각으로읽기("2027-01-15T00:00:00.123Z")?.toISOString()).toBe("2027-01-15T00:00:00.123Z");
  });

  it("자정 앞뒤로 날짜가 넘어가는 경우를 맞게 읽는다", () => {
    expect(한국시각으로읽기("2027-01-15T00:00")?.toISOString()).toBe("2027-01-14T15:00:00.000Z");
    expect(한국시각으로읽기("2027-12-31T23:59")?.toISOString()).toBe("2027-12-31T14:59:00.000Z");
  });

  it("없는 날짜는 거부한다", () => {
    expect(한국시각으로읽기("2027-02-30T09:00")).toBeNull();
    expect(한국시각으로읽기("2027-02-29T09:00")).toBeNull(); // 평년
    expect(한국시각으로읽기("2028-02-29T09:00")).not.toBeNull(); // 윤년
    expect(한국시각으로읽기("2027-04-31T09:00")).toBeNull();
    expect(한국시각으로읽기("2027-13-01T09:00")).toBeNull();
    expect(한국시각으로읽기("2027-00-10T09:00")).toBeNull();
  });

  it("없는 시각은 거부한다", () => {
    expect(한국시각으로읽기("2027-01-15T24:00")).toBeNull();
    expect(한국시각으로읽기("2027-01-15T09:60")).toBeNull();
    expect(한국시각으로읽기("2027-01-15T09:00:60")).toBeNull();
    expect(한국시각으로읽기("2027-01-15T09:00+24:00")).toBeNull();
    expect(한국시각으로읽기("2027-01-15T09:00+09:60")).toBeNull();
  });

  it("형식이 틀린 값은 거부한다", () => {
    for (const 값 of ["", "abc", "2027-01-15", "2027-01-15 09:00", "2027/01/15T09:00", "2027-1-5T9:00", "2027-01-15T09", "2027-01-15T09:00 +09:00"]) {
      expect(한국시각으로읽기(값), 값).toBeNull();
    }
  });

  it("서버 시간대와 상관없이 같은 결과가 나온다", () => {
    for (const 시간대 of ["UTC", "Asia/Seoul", "America/New_York", "Pacific/Auckland"]) {
      process.env.TZ = 시간대;
      expect(한국시각으로읽기("2027-01-15T09:00")?.toISOString(), 시간대).toBe("2027-01-15T00:00:00.000Z");
      expect(한국시각으로읽기("2027-03-14T02:30")?.toISOString(), 시간대).toBe("2027-03-13T17:30:00.000Z");
    }
  });
});

describe("한국시각으로표시", () => {
  it("UTC 시각을 한국 시각으로 보여 준다", () => {
    expect(한국시각으로표시(new Date("2027-01-15T00:00:00Z"))).toBe("2027-01-15 09:00");
    expect(한국시각으로표시(new Date("2027-01-14T15:00:00Z"))).toBe("2027-01-15 00:00");
    expect(한국시각으로표시(new Date("2027-12-31T14:59:00Z"))).toBe("2027-12-31 23:59");
  });

  it("서버 시간대와 상관없이 같은 결과가 나온다", () => {
    for (const 시간대 of ["UTC", "Asia/Seoul", "America/New_York"]) {
      process.env.TZ = 시간대;
      expect(한국시각으로표시(new Date("2027-01-15T00:00:00Z")), 시간대).toBe("2027-01-15 09:00");
    }
  });

  it("읽은 값을 다시 표시하면 입력과 같다", () => {
    const 시각 = 한국시각으로읽기("2027-06-01T18:45");
    expect(시각 && 한국시각으로표시(시각)).toBe("2027-06-01 18:45");
  });
});
