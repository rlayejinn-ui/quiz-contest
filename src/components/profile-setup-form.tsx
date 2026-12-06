"use client";
// 첫 로그인 뒤 역할과 표시 이름을 고르는 폼(DESIGN 8.3절). 이 화면의 `result`는 여기에 하나만 둔다.
import { useActionState } from "react";
import { 프로필만들기, type 폼상태 } from "@/app/auth/actions";
import { 표지 } from "@/lib/testids";

export function ProfileSetupForm() {
  const [상태, 폼동작, 처리중] = useActionState<폼상태, FormData>(프로필만들기, { 문구: "" });

  return (
    <form action={폼동작}>
      <fieldset>
        <legend>역할 (한 번 고르면 바꿀 수 없습니다)</legend>
        <p>
          <label>
            <input type="radio" name="role" value="setter" required /> 출제자: 대회를 열고 문항을 냅니다
          </label>
        </p>
        <p>
          <label>
            <input type="radio" name="role" value="player" required /> 응시자: 대회에 응시합니다
          </label>
        </p>
      </fieldset>
      <p>
        <label>
          표시 이름{" "}
          <input type="text" name="display_name" required minLength={1} maxLength={20} autoComplete="nickname" />
        </label>
      </p>
      <p>표시 이름은 순위표에 공개됩니다. 실명이 아닌 별명을 쓰세요(1~20자).</p>
      <p>
        <button type="submit" disabled={처리중}>
          시작하기
        </button>
      </p>
      <p role="status" data-testid={표지.결과}>
        {상태.문구}
      </p>
    </form>
  );
}
