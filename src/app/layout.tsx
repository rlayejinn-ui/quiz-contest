import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { 표지 } from "@/lib/testids";
import "./globals.css";

export const metadata: Metadata = {
  title: "공정한 온라인 퀴즈 대회",
  description: "출제자가 대회를 열고 응시자가 5분 안에 푸는 온라인 퀴즈 대회",
};

// 커밋 번호 앞 7자리. 배포(Vercel)에서는 시스템 환경 변수로 들어오고, 로컬에서는 없다.
const 커밋번호 = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        {/* 로그인 상태를 읽으므로 모든 화면이 요청마다 그려진다(DESIGN 14장) */}
        <SiteHeader />
        {children}
        <footer>
          <span data-testid={표지.빌드번호}>{커밋번호}</span>
          <span data-testid={표지.제출자}>1931 김예진</span>
        </footer>
      </body>
    </html>
  );
}
