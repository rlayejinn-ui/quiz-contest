// 대회 화면(DESIGN 9.2절). 머리(제목, 단계, 시각)는 외부인을 포함해 누구나(공고 2.1절), 자료와 문항(정답 포함)과
// 응시 목록은 그 대회의 출제자만 본다.
// 이 화면의 `result`는 ResultText 하나뿐이다. 출제자 영역의 모든 폼이 같은 `result`를 갱신한다.
// AI 초안은 모델 응답이 느릴 수 있어 서버 액션이 길게 걸린다. 허용 시간을 늘려 둔다(DESIGN 10.1절).
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CardSourceForm } from "@/components/card-source-form";
import { QuestionCardButtons } from "@/components/question-card-buttons";
import { QuestionForm } from "@/components/question-form";
import { ResultProvider, ResultText } from "@/components/result";
import { SourceForm } from "@/components/source-form";
import { 현재사용자 } from "@/lib/auth";
import { 단계안내 } from "@/lib/contest-rows";
import { 대회읽기, 출제자자료읽기 } from "@/lib/contests";
import { 식별자로읽기 } from "@/lib/form";
import { 한국시각으로표시 } from "@/lib/time";

export const maxDuration = 60;

export default async function 대회화면({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const 사용자 = await 현재사용자();
  if (사용자 && !사용자.프로필) redirect("/profile/setup");

  // 형식이 틀린 번호는 DB에 묻지 않고 「없음」으로 처리한다.
  const 번호 = 식별자로읽기(id);
  const 대회 = 번호 ? await 대회읽기(번호) : null;
  if (!번호 || !대회) notFound();

  const 출제자자료 = 사용자?.프로필?.역할 === "setter" ? await 출제자자료읽기(사용자.번호, 번호) : null;
  const 시작됨 = 대회.단계 !== "upcoming";

  return (
    <main>
      <p>
        <Link href="/">← 대회 목록</Link>
      </p>
      <h1>{대회.제목}</h1>
      <ResultProvider>
        <ul>
          <li>단계: {단계안내[대회.단계]}</li>
          <li>
            시간: {한국시각으로표시(대회.시작)} ~ {한국시각으로표시(대회.종료)}
          </li>
          <li>출제자: {대회.출제자이름}</li>
          <li>승인된 문항: {대회.승인문항수}개</li>
        </ul>
        <ResultText />

        {출제자자료 ? (
          <section>
            <h2>출제자 영역</h2>
            {시작됨 ? (
              <>
                <p>대회가 시작되어 자료와 문항을 더 고칠 수 없습니다.</p>
                <h3>자료</h3>
                <p style={{ whiteSpace: "pre-wrap" }}>{출제자자료.자료 || "(자료가 없습니다)"}</p>
              </>
            ) : (
              <>
                <h3>자료</h3>
                <SourceForm contestId={번호} initialSource={출제자자료.자료} />
                <h3>문항 넣기</h3>
                <QuestionForm contestId={번호} />
              </>
            )}

            <h3>문항 목록</h3>
            {출제자자료.문항들.length === 0 ? (
              <p>아직 문항이 없습니다.</p>
            ) : (
              출제자자료.문항들.map((문항, 순서) => (
                <article key={문항.번호}>
                  <h4>
                    문항 {순서 + 1} ({문항.승인 ? "승인됨" : "초안"})
                  </h4>
                  <p>{문항.본문}</p>
                  <ol>
                    {문항.선택지.map((선택지, 칸) => (
                      <li key={칸}>{선택지}</li>
                    ))}
                  </ol>
                  <p>정답: {문항.정답}번</p>
                  <p>판단 기준: {문항.판단기준 || "(없음)"}</p>
                  <p>근거 문장: {문항.근거문장 || "(없음)"}</p>
                  <p>근거의 출처: {문항.근거출처 || "(없음)"}</p>
                  {시작됨 || 문항.승인 ? null : (
                    <CardSourceForm contestId={번호} questionId={문항.번호} initialSource={문항.근거출처} />
                  )}
                  {시작됨 ? null : <QuestionCardButtons contestId={번호} questionId={문항.번호} approved={문항.승인} />}
                </article>
              ))
            )}

            <h3>응시 목록</h3>
            <p>아직 응시가 없습니다.</p>
          </section>
        ) : null}
      </ResultProvider>
    </main>
  );
}
