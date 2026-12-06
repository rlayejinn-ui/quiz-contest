// 모든 화면 위쪽의 안내(DESIGN 9.4절): 첫 화면 링크, 로그인한 사용자의 표시 이름과 역할, 로그아웃 단추.
import Link from "next/link";
import { 로그아웃 } from "@/app/auth/actions";
import { 역할이름, 현재사용자 } from "@/lib/auth";
import { 표지 } from "@/lib/testids";

export async function SiteHeader() {
  const 사용자 = await 현재사용자();

  return (
    <header>
      <nav>
        <Link href="/">첫 화면</Link>
        {사용자?.프로필 ? (
          <>
            {" · "}
            <span>
              {사용자.프로필.표시이름} ({역할이름[사용자.프로필.역할]})
            </span>
          </>
        ) : null}
        {사용자 ? (
          <form action={로그아웃} style={{ display: "inline", marginLeft: "0.5rem" }}>
            <button type="submit" data-testid={표지.로그아웃}>
              로그아웃
            </button>
          </form>
        ) : null}
      </nav>
    </header>
  );
}
