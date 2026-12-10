// 마이그레이션은 SQL Editor에 붙여 넣어 적용한다. 보이지 않는 특수 공백 글자를 그대로 적으면 붙여 넣으며
// 바뀔 수 있다(0003에서 U+2028, U+2029가 빠졌다. 0005가 이스케이프로 다시 적었다). 새 파일에는 쓰지 않는다.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

// 이미 운영 DB에 적용해 고치지 않는 파일.
const 예외 = ["0003_contests.sql"];

const 특수글자인가 = (번호: number) =>
  [0x85, 0xa0, 0x1680, 0x180e, 0x3000, 0xfeff].includes(번호) || (번호 >= 0x2000 && 번호 <= 0x206f);

describe("마이그레이션 SQL의 글자", () => {
  const 파일들 = readdirSync("db/migrations").filter((이름) => 이름.endsWith(".sql") && !예외.includes(이름));
  it.each(파일들)("%s에는 보이지 않는 특수 글자가 없다", (이름) => {
    const 찾은것 = [...readFileSync(`db/migrations/${이름}`, "utf8")]
      .map((글자) => 글자.codePointAt(0)!)
      .filter(특수글자인가)
      .map((번호) => `U+${번호.toString(16).padStart(4, "0")}`);
    expect(찾은것).toEqual([]);
  });
});
