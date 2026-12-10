// 실제 키로 AI 초안을 한 번 만들어 본다(F-8의 성공 갈래). 자료는 가상의 글이다.
// 키와 요청 머리글은 출력하지 않는다. 시도한 모델 이름과 응답 상태, 만든 초안만 출력한다.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { expect, it } from "vitest";
import { 초안만들기 } from "../../src/lib/ai";
import { 근거문장이자료에있는가 } from "../../src/lib/normalize";

const 자료 = [
  "가상의 섬 「모래섬」 안내문.",
  "모래섬에는 등대가 세 개 있다.",
  "섬의 대표 새는 흰제비이다.",
  "모래섬 우체국은 매주 수요일에 문을 닫는다.",
  "섬에서 항구까지는 배로 40분이 걸린다.",
  "섬의 축제는 해마다 9월에 열린다.",
].join("\n");

it("자료로 초안이 만들어진다", async () => {
  const 키 = parseEnv(readFileSync(".env.local", "utf8")).OPENROUTER_API_KEY;
  const 시작 = Date.now();
  const 기록하며가져오기: typeof fetch = async (주소, 초기값) => {
    const 응답 = await fetch(주소, 초기값);
    const 모델 = typeof 초기값?.body === "string" ? JSON.parse(초기값.body).model : "(모델 목록)";
    console.log(JSON.stringify({ 요청: new URL(String(주소)).pathname, 모델, 상태: 응답.status, 지난초: (Date.now() - 시작) / 1000 }));
    return 응답;
  };
  const 결과 = await 초안만들기(자료, { 키, 가져오기: 기록하며가져오기 });
  console.log(JSON.stringify({ 성공: 결과.성공, 걸린초: (Date.now() - 시작) / 1000, 이유: 결과.성공 ? undefined : 결과.이유 }));
  if (결과.성공) {
    for (const 초안 of 결과.초안들) {
      console.log(JSON.stringify({ ...초안, 근거가_자료에_있음: 근거문장이자료에있는가(초안.근거문장, 자료) }));
    }
  }
  expect(결과.성공).toBe(true);
});
