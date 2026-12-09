"use client";
// 대회 개최 폼(DESIGN 9.2절, 9.5절). 이 화면의 `result`는 여기에 하나만 둔다.
// 서버가 거부해도 입력 칸을 비우지 않으려고, 폼 동작(action) 대신 onSubmit에서 서버 액션을 직접 부른다.
// 브라우저 기본 검사(required 등)는 쓰지 않는다. 입력 확인은 서버와 DB가 하고 `result`에 「막힘」을 보여 준다.
import { useState, useTransition, type FormEvent } from "react";
import { 대회개최 } from "@/app/contests/actions";
import { 표지 } from "@/lib/testids";

export function ContestNewForm() {
  const [문구, 문구정하기] = useState("");
  const [처리중, 처리시작] = useTransition();

  function 제출(이벤트: FormEvent<HTMLFormElement>) {
    이벤트.preventDefault();
    const 폼 = new FormData(이벤트.currentTarget);
    처리시작(async () => {
      // 성공하면 서버 액션이 대회 화면으로 이동시키므로 여기로 돌아오는 것은 거부된 경우뿐이다.
      const 결과 = await 대회개최({ 문구: "" }, 폼);
      문구정하기(결과.문구);
    });
  }

  return (
    <form onSubmit={제출} noValidate>
      <p>
        <label>
          대회 이름{" "}
          <input type="text" name="title" autoComplete="off" data-testid={표지.대회제목} />
        </label>
      </p>
      <p>
        <label>
          시작 시각{" "}
          <input
            type="text"
            name="starts"
            autoComplete="off"
            placeholder="2026-12-15T09:00"
            data-testid={표지.대회시작}
          />
        </label>
      </p>
      <p>
        <label>
          종료 시각{" "}
          <input
            type="text"
            name="ends"
            autoComplete="off"
            placeholder="2026-12-15T09:30"
            data-testid={표지.대회종료}
          />
        </label>
      </p>
      <p>시각은 한국 시각(KST) 기준입니다. 예: 2026-12-15T09:00 또는 2026-12-15T09:00:00+09:00. 대회 길이는 6분 이상 24시간 이하입니다.</p>
      <p>
        <button type="submit" disabled={처리중} data-testid={표지.대회저장}>
          대회 만들기
        </button>
      </p>
      <p role="status" data-testid={표지.결과}>
        {문구}
      </p>
    </form>
  );
}
