"use client";
// [컴포넌트 이름은 React 규칙(훅을 쓰면 대문자 영문)이라 영문이다]
// 로그인 칸. 첫 화면과 /login이 함께 쓴다(DESIGN 9.1절). 이 화면의 `result`는 여기에 하나만 둔다.
import { useActionState, useState } from "react";
import { 이메일로그인, type 폼상태 } from "@/app/auth/actions";
import { 브라우저클라이언트만들기 } from "@/lib/supabase/browser";
import { 표지 } from "@/lib/testids";

export function LoginPanel({ 처음문구 = "" }: { 처음문구?: string }) {
  const [상태, 폼동작, 처리중] = useActionState<폼상태, FormData>(이메일로그인, { 문구: 처음문구 });
  const [깃허브문구, 깃허브문구정하기] = useState("");

  async function 깃허브로그인() {
    깃허브문구정하기("");
    const supabase = 브라우저클라이언트만들기();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) 깃허브문구정하기("실패: 깃허브 로그인을 시작하지 못했습니다");
  }

  return (
    <section aria-label="로그인">
      <h2>로그인</h2>
      <form action={폼동작}>
        <p>
          <label>
            이메일{" "}
            <input type="email" name="email" required autoComplete="username" data-testid={표지.로그인이메일} />
          </label>
        </p>
        <p>
          <label>
            비밀번호{" "}
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              data-testid={표지.로그인비밀번호}
            />
          </label>
        </p>
        <p>
          <button type="submit" disabled={처리중} data-testid={표지.로그인제출}>
            로그인
          </button>
        </p>
      </form>
      <p>
        <button type="button" onClick={깃허브로그인} data-testid={표지.깃허브로그인}>
          깃허브로 로그인
        </button>
      </p>
      <p role="status" data-testid={표지.결과}>
        {깃허브문구 || 상태.문구}
      </p>
    </section>
  );
}
