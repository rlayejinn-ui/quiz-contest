# 공정한 온라인 퀴즈 대회 웹 앱

기말 과제 앱입니다. 출제자가 대회를 열고 문항을 승인하면, 응시자가 5분 안에 풀고 순위표로 결과를 확인합니다.

- 제출자: 1931 김예진
- 앱 주소: https://quiz-contest-two.vercel.app
- 기술: Next.js(App Router, TypeScript), Supabase(Postgres, 인증), Vercel

## 접근 제한 방식

강의 7장과 8장을 섞어 씁니다. 모든 읽기와 쓰기는 서버 코드가 secret 키로 하고, `qz_` 테이블은 RLS를 켜고 정책을 두지 않으며 `anon`, `authenticated`의 테이블 권한과 함수 실행 권한을 회수해 브라우저에서 직접 접근하지 못하게 합니다. 자세한 내용은 `docs/DESIGN.md` 4장을 봅니다.

## 문서

| 문서 | 내용 |
|---|---|
| `docs/PRD.md` | 요구사항 |
| `docs/DESIGN.md` | 설계 |
| `docs/PLAN.md` | 구현 계획 |
| `docs/TEST-PLAN.md` | 시험 계획 |
| `docs/REVIEW-LOG.md` | 공고 변경에 따른 문서 수정 기록 |

## 개발

```
npm install
npm run dev        # 개발 서버
npm test           # 순수 함수 시험(Vitest)
npm run typecheck
npm run lint
npm run build
```

환경 변수는 `.env.example`의 이름대로 `.env.local`에 넣습니다. 값은 저장소에 올리지 않습니다.

(이 README는 초안입니다. 앱 주소와 설정 방법은 단계가 진행되면서 채웁니다.)
