"use client";
// 응시 화면(DESIGN 9.3절, 11장). 문항 전체를 한 화면에 보이고(「다음」 단추 없음), `answer-choice`는 `attempt-question` 안에 둔다.
// 남은 시간은 보여 주기만 한다. 0이 되어도 문항, 선택지, 제출 단추를 숨기거나 잠그거나 자동으로 내지 않는다.
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { 답안제출, 이탈기록 } from "@/app/contests/attempt-actions";
import { useResult } from "@/components/result";
import type { 응시문항 } from "@/lib/attempt-rows";
import { 남은시간글, 답칸접두, 이탈감지기, 이탈보냄지연 } from "@/lib/attempt-screen";
import { 표지 } from "@/lib/testids";

type 속성 = {
  contestId: string;
  attemptId: string;
  questions: 응시문항[];
  remainingMs: number;
  leaveCount: number;
  submitted: boolean;
};

const 구독없음 = () => () => {};
const 보관이름 = (응시번호: string) => `응시답:${응시번호}`;

export function AttemptForm({ contestId, attemptId, questions, remainingMs, leaveCount, submitted }: 속성) {
  const 정하기 = useResult();
  // 처음 받은 문항을 들고 있는다. 서버가 화면을 다시 그려 문항이 비어 와도 보던 문항이 사라지지 않는다.
  const [문항들] = useState(questions);
  const [제출함, 제출함정하기] = useState(submitted);
  const [남음, 남음정하기] = useState(remainingMs);
  const [이탈횟수, 이탈횟수정하기] = useState(leaveCount);
  const [처리중, 처리시작] = useTransition();
  const 폼참조 = useRef<HTMLFormElement>(null);
  // 화면 코드가 준비되기 전에는 제출 단추를 누를 수 없다(준비 전의 누름은 브라우저의 기본 폼 전송이 된다).
  const 준비됨 = useSyncExternalStore(
    구독없음,
    () => true,
    () => false,
  );

  // 남은 시간. 서버가 준 남은 시간에서 흐른 시간을 빼므로 브라우저 시계가 틀려도 어긋나지 않는다.
  useEffect(() => {
    if (제출함) return;
    const 마감 = performance.now() + remainingMs;
    const 재기 = () => 남음정하기(Math.max(0, 마감 - performance.now()));
    const 번호 = window.setInterval(재기, 500);
    return () => window.clearInterval(번호);
  }, [remainingMs, 제출함]);

  // 새로 고쳐도 고른 답이 남게 브라우저에만 잠시 보관한다(DESIGN 9.3절).
  useEffect(() => {
    try {
      const 보관 = JSON.parse(window.sessionStorage.getItem(보관이름(attemptId)) ?? "{}") as Record<string, string>;
      for (const 칸 of 폼참조.current?.querySelectorAll<HTMLInputElement>("input[type=radio]") ?? []) {
        if (보관[칸.name] === 칸.value) 칸.checked = true;
      }
    } catch {
      // 보관한 값이 없거나 읽을 수 없으면 빈 상태로 둔다
    }
  }, [attemptId]);

  // 화면 이탈 기록. 보내지 못한 것은 돌아온 뒤 한 번 다시 보낸다(DESIGN 11장).
  useEffect(() => {
    if (제출함) return;
    let 못보냄 = false;
    const 보내기 = async (다시보내기: boolean) => {
      const 새횟수 = await 이탈기록(attemptId).catch(() => null);
      if (새횟수 !== null) 이탈횟수정하기(새횟수);
      else if (!다시보내기) 못보냄 = true;
    };
    // 새로 고침도 화면이 hidden이 된다. 늦춰 보내면 문서가 내려가는 경우에는 보내지 않는다(DESIGN 11장).
    // 정리할 때 타이머를 지우지 않는다. 이미 일어난 이탈은 앱 안에서 옮겨 가도 기록한다.
    const 감지 = 이탈감지기(() => window.setTimeout(() => void 보내기(false), 이탈보냄지연));
    const 돌아옴 = (보임: boolean, 포커스: boolean) => {
      감지.돌아옴(보임, 포커스);
      if (보임 && 못보냄) {
        못보냄 = false;
        void 보내기(true);
      }
    };
    const 보임바뀜 = () => {
      if (document.visibilityState === "hidden") 감지.벗어남();
      else 돌아옴(true, document.hasFocus());
    };
    const 흐림 = () => 감지.벗어남();
    const 포커스 = () => 돌아옴(document.visibilityState === "visible", true);
    document.addEventListener("visibilitychange", 보임바뀜);
    window.addEventListener("blur", 흐림);
    window.addEventListener("focus", 포커스);
    return () => {
      document.removeEventListener("visibilitychange", 보임바뀜);
      window.removeEventListener("blur", 흐림);
      window.removeEventListener("focus", 포커스);
    };
  }, [attemptId, 제출함]);

  function 고름() {
    if (!폼참조.current) return;
    const 고른것 = [...new FormData(폼참조.current).entries()].filter(([이름]) => 이름.startsWith(답칸접두));
    try {
      window.sessionStorage.setItem(보관이름(attemptId), JSON.stringify(Object.fromEntries(고른것)));
    } catch {
      // 보관할 수 없어도 응시에는 지장이 없다
    }
  }

  function 제출(이벤트: FormEvent<HTMLFormElement>) {
    // 폼의 action으로 두면 처리 뒤에 고른 답이 지워지므로 직접 보낸다
    이벤트.preventDefault();
    const 폼 = new FormData(이벤트.currentTarget);
    처리시작(async () => {
      try {
        const 결과 = await 답안제출(폼);
        정하기(결과.문구);
        if (결과.성공) {
          제출함정하기(true);
          window.sessionStorage.removeItem(보관이름(attemptId));
        }
      } catch {
        정하기("실패: 잠시 뒤 다시 시도하세요");
      }
    });
  }

  const 돌아가기 = (
    <p>
      <Link href={`/contests/${contestId}`}>대회 화면으로(내 답안, 순위표)</Link>
    </p>
  );

  // 이미 낸 응시에 다시 들어온 경우: 입력 없이 결과(`result`)와 링크만 보인다
  if (submitted && 문항들.length === 0) return 돌아가기;

  return (
    <>
      {제출함 ? null : (
        <>
          <p>남은 시간: {남은시간글(남음)}</p>
          {남음 <= 0 ? <p>제한 시간이 지났습니다. 지금 내면 지각으로 접수되어 0점입니다.</p> : null}
          <p>응시 화면을 {이탈횟수}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.</p>
        </>
      )}
      <form ref={폼참조} noValidate onSubmit={제출} onChange={고름}>
        <input type="hidden" name="attempt_id" value={attemptId} />
        {문항들.map((문항, 순서) => (
          <section key={문항.번호} data-testid={표지.응시문항}>
            <fieldset disabled={제출함}>
              <legend>문항 {순서 + 1}</legend>
              <p style={{ whiteSpace: "pre-wrap" }}>{문항.본문}</p>
              {문항.선택지.map((선택지) => (
                <p key={선택지.번호}>
                  <label data-testid={표지.답선택지}>
                    <input type="radio" name={`${답칸접두}${문항.번호}`} value={선택지.번호} /> {선택지.글}
                  </label>
                </p>
              ))}
            </fieldset>
          </section>
        ))}
        {제출함 ? null : (
          <button type="submit" disabled={!준비됨 || 처리중} data-testid={표지.답제출}>
            제출
          </button>
        )}
      </form>
      {제출함 ? 돌아가기 : null}
    </>
  );
}
