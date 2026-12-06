# REVIEW-LOG

공고나 검토 결과 때문에 `docs/PRD.md`와 `docs/DESIGN.md`를 고칠 때마다, 어느 공고 절에서 나왔는지와 고친 위치를 남기는 기록이다. 항목은 위에서 아래로 쌓는다.

- 제출자: 1931 김예진

## 2026-12-05 공고 보완판(2026-12-04) 6건 반영

- 기준 공고: `docs/기말 과제 공고 261204.pdf`(커밋 `3fb4ae2`). 이 판의 첫머리에 「파란 글자는 이날 더한 곳임(6건). 나머지 내용은 11/27 공고와 같음」이라고 적혀 있다.
- 고치기 전 문서의 판: `docs/PRD.md`, `docs/DESIGN.md` 모두 커밋 `1643d7e`.
- 확인한 방법: 새 공고 PDF와 11/27 공고 PDF를 텍스트로 뽑아 낱말 단위로 비교했다. 「(2026-12-04 더함)」이 붙은 곳 말고는 차이가 없었다(쪽 번호와 줄바꿈 차이는 제외). 표시가 7곳이고 공고 머리말은 6건이라고 하는데, 2.6.6항의 두 곳(문항 전체를 한 화면에, `answer-choice` 위치)을 한 건으로 묶으면 6건이다.
- 고친 곳은 문서뿐이다. 코드는 아직 없다.

| 번호 | 공고 근거 | 새로 정해진 내용 | PRD에서 고친 곳 | DESIGN에서 고친 곳 |
|---|---|---|---|---|
| 1 | 2.2절 5번(「제한 시간이 지난 뒤 응시 화면에 다시 들어와도…」). 관련: 2.2절 4번 | 제한 시간(300초)이나 종료 시각이 지난 뒤에도 응시 화면에 문항과 선택지가 남고, 답을 고르고 제출할 수 있다. 채점 프로그램은 300초가 지나고 15초쯤 뒤에 제출한다. 지각 제출은 접수하되 0점이고 `result`는 「지각」으로 시작한다 | FR-22, FR-23, FR-24, FR-29, FR-30, 10장 위험 표, 12장 3번 | 5.4절(`qz_attempt_view`), 5.5절(응시 시작의 순서, 제출), 6장 표, 7장(남은 시간 표시), 9.2절(이어 풀기 링크), 9.3절, 12장(시험 가능성) |
| 2 | 2.6.1항(「첫 화면의 대회 목록에는 시작 전, 진행 중, 끝난 대회를 모두 보여 줌」) | 대회가 50개여도 목록이 한 화면에 모두 보인다. 쪽 나누기, 「더 보기」, 개수 제한을 두지 않는다 | FR-51 | 5.4절(`qz_contests_public`), 9.1절, 9.4절 |
| 3 | 2.6.6항(「응시 화면에 그 응시의 문항 전체를 1개 화면에 보여 줌」, 「선택지는 그 문항의 attempt-question 요소 안에 둠」) | 문항을 하나씩 「다음」으로 넘기지 않는다. `answer-choice`는 해당 `attempt-question` 안에 둔다 | FR-52 | 9.3절 |
| 4 | 2.6.10항(「채점 프로그램은 문항을 넣기 전에 대회의 자료를 source-text에 넣음」) | 자료를 먼저 넣고 `source-save`를 누른 뒤 문항을 저장하고 승인한다. 승인 규칙은 2.5절 3번 그대로다 | FR-53 | 9.2절(출제자 영역의 자료 칸) |
| 5 | 2.6.10항(「초안은 본문 글과 question-approve가 같은 카드(표라면 같은 행) 안에 있는 것임」) | 카드 하나에 초안 하나, 본문은 글자로, `question-approve`는 같은 카드 안에, 다른 초안의 본문은 두지 않는다 | FR-54 | 9.2절(문항 목록 카드) |
| 6 | 3.2절 1번(「앱 코드: 아래 문서를 뺀 모든 파일…」) | 마감 뒤에 앱 코드를 바꾸면 앱 점수가 -11점이다. 앱 코드는 `*.md`, 저장소 맨 위의 `docs/`, `report/`, `.claude/`, `tests/`, `*.test.*`, `*.spec.*`를 뺀 모든 파일이다 | FR-55, OPS-6, 5.5절, 10장 위험 표 | 12장(폴더 구조), 14장, 14.1절, 15장 9번 |

### 변경 전 상태(커밋 `1643d7e`의 문서 내용)

구현 전이므로 실제 동작이 아니라 설계 문서의 문구를 비교한 것이다.

1. DESIGN 5.5절의 `qz_start_attempt`는 「시각 범위 검사(2번), 문항 수 검사(3번), 기존 응시 확인(4번)」 순서였다. 종료 시각이 지난 뒤에 기존 응시로 이 함수를 부르면 시각 검사에서 거부되는 순서다. PRD FR-24도 대회 단계와 무관하게 동작해야 한다는 말이 없었다.
2. DESIGN 5.4절의 `qz_contests_public()`과 9.4절은 목록에 어떤 단계의 대회를 넣는지, 개수 제한이 없는지 적지 않았다.
3. DESIGN 9.3절은 `answer-choice`가 `attempt-question` 안에 있다고 적었지만, 문항 전체를 한 화면에 보여 준다는 말과 「다음」 단추를 두지 않는다는 말은 없었다.
4. DESIGN 9.2절에는 `source-text`와 `source-save`가 있었지만, 문항 넣기 전에 먼저 저장한다는 순서와 저장해도 다른 폼의 입력이 남는다는 말은 없었다.
5. DESIGN 9.2절은 「초안마다 `question-approve`」라고만 적었다. 카드 구성, 본문을 글자로 보이는 것, 다른 초안의 본문을 두지 않는 것은 없었다.
6. PRD OPS-3은 마감 뒤에 아무것도 바꾸지 않는다고만 적었고, 문서와 앱 코드의 구분, 마감 전에 확정할 파일 목록은 없었다.

### 남은 일

- `docs/PLAN.md`와 마감 체크리스트는 아직 없다. 만들 때 PRD 5.5절과 DESIGN 14.1절의 「마감 전 최종 확정할 파일」 목록과 점검 명령을 그대로 옮긴다.
- 이 기록은 공고가 바뀐 사실과 고친 위치를 남긴 것이다. 보고서의 3.3절 5번 사례로 쓸지는 별도로 판단한다. 쓰려면 고치기 전 커밋(`1643d7e`)과 알린 곳(공고를 넣은 커밋 `3fb4ae2`)이 모두 `final`의 이력에 있어야 하고, 고치기 전 상태를 직접 실행해서 얻은 증거가 따로 필요하다. 지금은 코드가 없으므로 그런 증거가 없다.

## 2026-12-06 DESIGN 4.1절의 기본 권한 설명이 틀렸음(`pg_default_acl` 조회로 발견)

마이그레이션 0001을 쓰다가 설계 문서가 Supabase의 기본 권한을 잘못 적은 것을 찾았다. 코드가 아니라 **문서의 사실 오류**이고, 클로드가 쓴 판이다. 이 항목은 사실과 한계를 그대로 적는다.

### 틀린 곳

- 파일과 줄: `docs/DESIGN.md` 4.1절의 「프로젝트 설정」 불릿(커밋 `571aaa9`가 더한 줄).
- 커밋 `571aaa9`(2026-12-05 20:02:00 +0900, 「docs: Supabase 프로젝트 설정과 Vercel 함수 지역 결정 반영」)의 원문: 「**Grant API access to new tables automatically 끔**. 새 테이블에 `anon`, `authenticated`, `service_role`의 권한이 자동으로 붙지 않는다. 그래서 마이그레이션이 서버가 쓰는 권한을 **명시적으로, 필요한 만큼만** 준다.」
- 같은 불릿의 다음 줄은 `service_role`에 「필요한 것만 `grant`한다」고 적었지만, 기본으로 붙어 있는 권한을 먼저 회수하라는 말이 없었다. 위 전제가 맞다면 필요 없는 말이었다.
- 실제: 자동 부여를 꺼도 `postgres`가 `public`에 만드는 새 테이블에는 `anon`, `authenticated`, `service_role` 모두에 `Dxtm`(D=truncate, x=references, t=trigger, m=maintain)이 기본 권한으로 붙는다. 설계대로 `grant`만 했다면 `service_role`이 쓰지 않을 truncate 등의 권한을 계속 갖게 되어 「쓰지 않는 권한은 주지 않는다」(같은 절)와 어긋났을 것이다. `anon`, `authenticated`에 붙은 권한은 DESIGN 4.1절 앞쪽의 `revoke all ... from anon, authenticated`가 막으므로 설계에 이미 있던 방어선이 이 부분은 덮었다(두 번째 방어선이라고 적어 둔 줄).

### 조회한 쿼리와 결과 원문

- 세션: 제목 「PLAN 7.1절 진행」, 세션 번호 `local_a7a7c968-837b-47ee-961f-49088a3613ef`(2026-12-06 15:45:22 +0900 생성). 이 세션의 대화 기록 파일은 `eadb50c6-6f58-462c-9a66-b0aebb93ad35.jsonl`이다.
- 조회 시각: 도구 호출 2026-12-06T07:04:01Z(16:04:01 +0900), 결과 수신 07:04:07Z(16:04:07 +0900). 대화 기록 파일의 타임스탬프로 확인했다.
- 도구: Supabase MCP `execute_sql`(읽기 전용 연결, `show transaction_read_only`가 `on`, 프로젝트 `zxglahtmdvfzohykvvgv`).

쿼리 원문:

```sql
select defaclrole::regrole as 소유역할, defaclnamespace::regnamespace as 스키마, defaclobjtype as 종류, defaclacl::text as 권한 from pg_default_acl order by 1,2,3;
```

결과 원문(도구가 돌려준 JSON 그대로, 줄은 바꾸지 않음):

```json
[{"소유역할":"supabase_admin","스키마":"public","종류":"S","권한":"{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"public","종류":"f","권한":"{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"public","종류":"r","권한":"{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"extensions","종류":"S","권한":"{postgres=r*w*U*/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"extensions","종류":"f","권한":"{postgres=X*/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"extensions","종류":"r","권한":"{postgres=a*r*w*d*D*x*t*m*/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"realtime","종류":"S","권한":"{postgres=rwU/supabase_admin,dashboard_user=rwU/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"realtime","종류":"f","권한":"{postgres=X/supabase_admin,dashboard_user=X/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"realtime","종류":"r","권한":"{postgres=a*r*wdDxtm/supabase_admin,dashboard_user=arwdDxtm/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"graphql_public","종류":"S","권한":"{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"graphql_public","종류":"f","권한":"{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"graphql_public","종류":"r","권한":"{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"graphql","종류":"S","권한":"{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"graphql","종류":"f","권한":"{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}"},{"소유역할":"supabase_admin","스키마":"graphql","종류":"r","권한":"{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}"},{"소유역할":"postgres","스키마":"public","종류":"S","권한":"{postgres=rwU/postgres}"},{"소유역할":"postgres","스키마":"public","종류":"f","권한":"{postgres=X/postgres}"},{"소유역할":"postgres","스키마":"public","종류":"r","권한":"{postgres=arwdDxtm/postgres,anon=Dxtm/postgres,authenticated=Dxtm/postgres,service_role=Dxtm/postgres}"},{"소유역할":"postgres","스키마":"storage","종류":"S","권한":"{postgres=rwU/postgres,anon=rwU/postgres,authenticated=rwU/postgres,service_role=rwU/postgres}"},{"소유역할":"postgres","스키마":"storage","종류":"f","권한":"{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}"},{"소유역할":"postgres","스키마":"storage","종류":"r","권한":"{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}"},{"소유역할":"supabase_auth_admin","스키마":"auth","종류":"S","권한":"{postgres=rwU/supabase_auth_admin,dashboard_user=rwU/supabase_auth_admin}"},{"소유역할":"supabase_auth_admin","스키마":"auth","종류":"f","권한":"{postgres=X/supabase_auth_admin,dashboard_user=X/supabase_auth_admin}"},{"소유역할":"supabase_auth_admin","스키마":"auth","종류":"r","권한":"{postgres=arwdDxtm/supabase_auth_admin,dashboard_user=arwdDxtm/supabase_auth_admin}"}]
```

읽는 법(위 원문을 클로드가 정리한 것이며 원문이 아니다): 이 앱의 테이블은 SQL Editor에서 `postgres` 역할로 만들므로 해당하는 행은 `소유역할=postgres, 스키마=public, 종류=r(테이블)`이고, 권한은 `anon=Dxtm`, `authenticated=Dxtm`, `service_role=Dxtm`이다. 같은 `postgres`의 `public` 함수(`f`)는 `postgres=X`뿐이라 `anon` 등에 기본 실행 권한이 붙어 있지 않다(다만 `PUBLIC` 기본 실행 권한은 이 목록에 나오지 않으므로 DESIGN의 `revoke execute ... from public`은 그대로 필요하다).

### 규칙을 알린 곳

- 커밋 `8824a07`(2026-12-03 20:42:18 +0900, 공고 11/27판)의 공고 2.7.1항. 알린 시각이 틀린 시각(`571aaa9`, 2026-12-05 20:02:00 +0900)보다 앞선다.
- **한계**: 2.7.1항에는 기본 권한에 관한 규정이 없다. 관련 있는 불릿은 둘뿐이다. 「강의 8장 방식: Supabase 로그인과 접근 제한(RLS)」(8장 방식을 쓰면 접근 제한을 지켜야 함)과 「어느 방식이든 2장의 규칙을 어떻게 지킬지 스스로 정해야 함」이다. 공고가 이 오류를 직접 금지한 것은 아니다. 이 사례가 보고서 3.3절 5번에 쓸 만한 「규칙을 어긴 사례」인지는 이 한계 때문에 따로 판단해야 한다.

### 직접 확인한 것과 없는 것

| 항목 | 상태 |
|---|---|
| 틀린 판이 든 커밋 | 있음: `571aaa9`(위 원문 인용). PLAN 6절 5번의 「틀리게 만든 판이 든 커밋의 번호」에 해당 |
| 조회 쿼리와 결과 원문 | 이 문서에 있음. 같은 호출이 보이는 대화 화면 캡처는 아직 없음(**사용자 직접**, PLAN 6절 4번은 MCP 호출을 대화 화면으로 남기라고 함) |
| 클로드의 잘못된 보고가 보이는 대화 화면 | 없음. 틀린 문장은 이전 세션이 쓴 문서에 있고, 이 세션에서 클로드가 스스로 찾았다. 이전 세션의 이름과 시각은 이 기록에서 확인하지 않았다 |
| 고치기 전 배포 앱의 `build-sha` 캡처(PLAN 6절 3번) | 없음. 틀린 곳이 배포된 앱의 동작이 아니라 문서이고, 고치기 전 상태(`571aaa9`)는 이미 푸시되어 있었지만 캡처하지 않았다 |
| 실제 테이블에서 `Dxtm`이 붙는지 | **확인하지 않았다.** 위 조회는 기본 권한(`pg_default_acl`)이고 이 시점에 `qz_` 테이블이 DB에 없었다. 「새 테이블에 기본으로 붙는다」는 기본 권한의 정의에서 나온 추론이다. 마이그레이션 0001을 적용한 뒤 `has_table_privilege`나 `information_schema.role_table_grants`로 `qz_profiles`의 권한이 `service_role`의 `select`뿐인지 조회해 확인한다(0001이 기본 권한을 이미 회수하므로 고치기 전 상태가 실제 테이블에서 재현되지는 않는다) |

### 고친 곳

- 마이그레이션 `db/migrations/0001_profiles.sql`: 커밋 `394dfb8`(2026-12-06 16:07:27 +0900). 기본 권한을 `alter default privileges for role postgres in schema public revoke all ...`로 회수하고, `qz_profiles`에서 `anon`, `authenticated`, `service_role`의 권한을 모두 회수한 뒤 `service_role`에 `select`만 준다. 쓰기는 `security definer` 함수가 한다. **DB에는 아직 적용하지 않았다.**
- 문서 `docs/DESIGN.md` 4.1절: 커밋 `a54f0a3`(2026-12-06 16:10:45 +0900). 틀린 전제를 고치고 조회 사실과 회수 순서를 적었다.
- **순서 위반을 밝힌다**: `CLAUDE.md`는 문서와 다르게 만들어야 하면 코드를 고치기 전에 문서부터 고치라고 하는데, 이 건은 코드(`394dfb8`)를 먼저 커밋하고 문서(`a54f0a3`)를 3분 뒤에 고쳤다. 문서 오류를 코드를 쓰던 중에 찾았기 때문이다. 이 기록(REVIEW-LOG)은 그 뒤에 쓴다.
- 두 커밋 모두 이 기록을 쓸 시점에는 푸시하지 않았다.

### 남은 일

- 사용자: 마이그레이션 0001을 SQL Editor에서 적용한다. 적용한 뒤 클로드가 `execute_sql`로 `qz_profiles`의 테이블 권한과 함수 실행 권한을 조회해 위 표의 「실제 테이블」 칸을 채운다.
- 이 세션의 제목 「PLAN 7.1절 진행」은 PLAN 2.4절의 규칙(`퀴즈-<단계번호>-<일>`, 예: `퀴즈-1-기반`)과 다르다. 보고서의 증거는 세션 이름으로 가리키므로, 제목을 규칙대로 바꿀지는 사용자가 정한다. 바꾸면 이 기록의 세션 이름도 함께 고쳐야 한다(세션 번호는 그대로이므로 가리키는 대상은 바뀌지 않는다).
- `report/evidence/INDEX.md`에는 아직 쓰지 않았다. 보고서 사례로 쓸지 판단한 뒤(위 「한계」) 쓴다.
