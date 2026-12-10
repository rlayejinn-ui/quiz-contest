// 응시 화면(DESIGN 9.3절). 내 응시가 있는 사람만 본다. 대회 단계와 시각으로 막지 않는다(공고 2.2절 5번).
// 문항과 선택지는 `qz_attempt_view`가 섞인 순서로 주며 정답은 오지 않는다. 브라우저에는 선택지의 화면 위치만 보낸다.
// 이 화면의 `result`는 하나다.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AttemptForm } from "@/components/attempt-form";
import { ResultProvider, ResultText } from "@/components/result";
import { 화면문항 } from "@/lib/attempt-rows";
import { 응시화면읽기 } from "@/lib/attempts";
import { 현재사용자 } from "@/lib/auth";
import { 대회읽기 } from "@/lib/contests";
import { 식별자로읽기 } from "@/lib/form";
import { 제출결과문구 } from "@/lib/result";

export default async function 응시화면({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const 사용자 = await 현재사용자();
  if (!사용자) redirect("/login");
  if (!사용자.프로필) redirect("/profile/setup");

  const 번호 = 식별자로읽기(id);
  const 대회 = 번호 ? await 대회읽기(번호) : null;
  if (!번호 || !대회) notFound();

  const 응시 = await 응시화면읽기(사용자.번호, 번호);
  // 응시를 시작하지 않았으면 대회 화면으로 돌려보낸다
  if (!응시) redirect(`/contests/${번호}`);

  return (
    <main>
      <p>
        <Link href={`/contests/${번호}`}>← 대회 화면</Link>
      </p>
      <h1>{대회.제목}</h1>
      <ResultProvider 처음={응시.제출 ? 제출결과문구(응시.제출) : ""}>
        <ResultText />
        <AttemptForm
          contestId={번호}
          attemptId={응시.응시번호}
          questions={화면문항(응시.문항들)}
          remainingMs={응시.남은밀리초}
          leaveCount={응시.이탈횟수}
          submitted={응시.제출 !== null}
        />
      </ResultProvider>
    </main>
  );
}
