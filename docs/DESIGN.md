# 설계: 공정한 온라인 퀴즈 대회 웹 앱

- 제출자: 1931 김예진
- 작성일: 2026-12-03
- 상태: 확정(2026-12-03, 15장의 기본값 8건 포함). 2026-12-05에 공고 보완판(2026-12-04)의 6건을 반영함(근거와 고친 위치는 `docs/REVIEW-LOG.md`). 구현 전에 `docs/PRD.md`(이하 PRD)의 요구사항을 어떻게 만족할지 정한 문서임
- 관련 문서: `docs/PRD.md`, `docs/기말 과제 공고 261126.md`(이하 공고). 구현 계획은 `docs/PLAN.md`, 시험 계획은 `docs/TEST-PLAN.md`에서 다룸

## 1. 설계 원칙

1. **규칙은 DB가 마지막으로 지킨다.** 화면과 서버 코드가 먼저 막더라도, 같은 규칙을 DB 제약, 트리거, 함수에도 둔다(PRD SEC-6).
2. **시각 판정은 DB의 `now()` 하나로 한다.** Vercel 서버와 Supabase 서버의 시계가 어긋나도 판정이 갈리지 않게 한다(PRD SEC-5).
3. **브라우저는 DB에 직접 닿지 않는다.** 데이터는 모두 서버 코드가 secret 키로 읽고 쓴다. 같은 시각에 RLS와 권한 회수로 브라우저의 직접 접근도 막는다(PRD D1~D3).
4. **응답에는 필요한 열만 담는다.** `select *`를 쓰지 않는다. 정답, 남의 답안, 이메일은 응답을 만드는 함수가 애초에 가져오지 않는다.
5. **정답은 공개 시각 전에 서버 밖으로 나가지 않는다.** 화면에서 숨기는 것으로는 충분하지 않다.
6. **먼저 기본 흐름을 동작시키고 그 위에 막는 장치를 쌓는다.** 기본 기능이 안 되면 막은 것으로 인정되지 않는다(PRD SEC-9).

## 2. 기술 스택과 환경 변수

| 구분 | 선택 | 비고 |
|---|---|---|
| 프레임워크 | Next.js(App Router), TypeScript | 설치한 버전의 문서를 구현 전에 확인한다. 세션 갱신 파일 이름이 버전에 따라 `middleware.ts` 또는 `proxy.ts`로 다르다 |
| 배포 | Vercel | `main` 브랜치가 Production |
| DB와 인증 | Supabase(새 프로젝트) | Postgres, Auth(깃허브 로그인, 이메일·비밀번호) |
| Supabase 클라이언트 | `@supabase/supabase-js`, `@supabase/ssr` | 세션은 쿠키로 보관 |
| AI | 오픈라우터 무료 모델 | 서버에서만 호출 |
| 시험 | Vitest(순수 함수), SQL 시험, Playwright(배포 앱) | 계획은 `docs/TEST-PLAN.md` |

환경 변수(값은 저장소에 쓰지 않는다. `.env.local`은 `.gitignore`에 넣고, 이름만 적은 `.env.example`을 커밋한다):

| 이름 | 쓰는 곳 | 브라우저 노출 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 서버, 브라우저(로그인용) | 가능 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 서버, 브라우저(로그인용) | 가능 |
| `SUPABASE_SECRET_KEY` | 서버 전용(데이터 읽기·쓰기) | **금지** |
| `OPENROUTER_API_KEY` | 서버 전용(AI 호출) | **금지** |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | 화면 아래 `build-sha` | 가능. Vercel이 넣어 줌(프로젝트 설정에서 시스템 환경 변수 노출을 켜야 함) |

- `SUPABASE_SECRET_KEY`를 읽는 파일은 첫 줄에 `import "server-only"`를 둔다. 클라이언트 컴포넌트가 가져오면 빌드가 실패한다.

## 3. 구성과 요청 흐름

```mermaid
flowchart LR
  B[브라우저] -- 화면 요청·서버 액션 --> N[Next.js 서버 코드<br/>Vercel]
  B -- 로그인만 --> A[Supabase Auth]
  N -- 사용자 확인 getUser --> A
  N -- secret 키로 함수 호출·조회 --> D[(Supabase Postgres<br/>qz_ 테이블, RLS 켬)]
  N -- OPENROUTER_API_KEY --> O[오픈라우터]
  B -. 직접 접근은 RLS와 권한 회수로 거부 .-> D
```

- 브라우저가 Supabase에 직접 보내는 요청은 **깃허브 로그인 시작 한 가지**뿐이다. 이메일·비밀번호 로그인은 서버 액션이 처리한다.
- 서버 액션과 서버 컴포넌트는 모두 아래 순서를 따른다.
  1. `getUser()`로 로그인한 사용자를 확인한다(쿠키 속 값을 그대로 믿지 않고 Auth 서버에 확인).
  2. `qz_profiles`에서 역할을 읽는다.
  3. 입력을 검증한다.
  4. DB 함수를 부른다. 규칙 판정은 이 함수 안에서 한다.
  5. 결과를 `result` 문구로 바꿔 돌려준다.
- 사용자 번호는 세션에서만 얻는다. 요청 본문이 보낸 사용자 번호는 쓰지 않는다.

## 4. 접근 제한 설계(강의 7장 + 8장 혼합)

| 층 | 하는 일 |
|---|---|
| 서버 코드(7장 방식) | 로그인 확인, 역할 확인, 필요한 열만 선별해 응답 |
| DB 함수 | 시각, 소유자, 역할, 개수 같은 규칙 판정과 변경을 한 트랜잭션에서 처리 |
| 트리거와 제약 | 함수를 거치지 않은 변경도 규칙을 어기지 못하게 막음 |
| RLS와 권한 회수(8장 방식) | 브라우저가 publishable 키로 `qz_` 테이블과 함수에 직접 접근하는 것을 거부 |

### 4.1 RLS와 권한

- 모든 `qz_` 테이블에 `enable row level security`와 `force row level security`를 켠다. **정책은 만들지 않는다.** 정책이 없으면 `anon`과 `authenticated`는 어떤 행도 읽거나 쓰지 못한다. secret 키(`service_role`)는 RLS를 건너뛰므로 서버 코드는 동작한다.
- 정책에만 의존하지 않도록 테이블 권한도 회수한다.
  - `revoke all on all tables in schema public from anon, authenticated;`를 `qz_` 테이블에 적용한다.
  - 앞으로 만들 테이블에도 `alter default privileges ... revoke all ... from anon, authenticated`를 적용한다.
- 함수는 만들면 기본으로 `PUBLIC`에 실행 권한이 붙는다. 그래서 모든 `qz_` 함수에 아래를 적용한다.
  - `revoke execute on function ... from public, anon, authenticated;`
  - `grant execute on function ... to service_role;`
  - `set search_path = public, pg_temp`를 함수에 지정한다.
- **프로젝트 설정(2026-12-05 확인, 사용자가 만들 때 고른 값)**: Enable Data API 켬, Enable RLS on new tables automatically 켬, **Grant API access to new tables automatically 끔**. 이 설정을 끄면 `select`, `insert`, `update`, `delete`의 자동 부여가 빠질 뿐이다. 2026-12-06에 `pg_default_acl`을 조회해 보니 `postgres`가 `public`에 만드는 새 테이블에는 `anon`, `authenticated`, `service_role` 모두에 `Dxtm`(truncate, references, trigger, maintain)이 기본으로 붙는다(조회한 쿼리와 결과 원문은 `docs/REVIEW-LOG.md`의 2026-12-06 항목). 처음에 이 문서는 「권한이 자동으로 붙지 않는다」고 적었는데 틀린 말이었다. 그래서 마이그레이션이 **기본 권한 자체를 회수**(`alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role` 등)하고, 서버가 쓰는 권한만 **명시적으로, 필요한 만큼만** 준다.
  - `service_role`에는 서버 코드가 실제로 쓰는 테이블 권한(`select`, `insert`, `update`, `delete` 중 필요한 것만)과 `qz_` 함수의 `execute`만 `grant`한다. 쓰지 않는 권한은 주지 않는다. 테이블마다 먼저 `revoke all ... from public, anon, authenticated, service_role`을 하고 나서 `grant`한다. 어떤 테이블에 무엇을 주었는지는 마이그레이션 주석에 한글로 적는다. 테이블에 직접 쓰지 않는 테이블은 `select`만 주고 쓰기는 `security definer` 함수가 한다(4.2절, 마이그레이션 0001의 `qz_profiles`).
  - `anon`과 `authenticated`에는 아무것도 주지 않는다. 자동 부여가 꺼져 있어도 위의 `revoke`는 그대로 둔다(자동 부여 설정이 바뀌거나 다른 경로로 권한이 붙은 경우에 대비한 두 번째 방어선).
  - 함수는 이 설정과 상관없이 기본으로 `PUBLIC`에 실행 권한이 붙으므로 위의 `revoke execute`는 꼭 필요하다.
  - 마이그레이션을 적용한 뒤 `has_table_privilege`, `has_function_privilege`로 의도한 권한만 있는지 조회해 확인한다(권한이 모자라면 서버 코드가 「permission denied」로 실패한다).
  - **`qz_`가 아닌 `public` 함수도 닫는다(2026-12-06 `get_advisors`로 발견).** 「새 테이블에 RLS 자동 켜기」 설정이 `public.rls_auto_enable()`(이벤트 트리거 `ensure_rls`가 부르는 `SECURITY DEFINER` 함수, 소유자 `postgres`)을 만들어 두었고, 권한이 비어 있어 기본값대로 `PUBLIC`(곧 `anon`, `authenticated`)이 `/rest/v1/rpc/rls_auto_enable`로 부를 수 있었다. 이 함수는 직접 부르면 오류만 오고 데이터는 오지 않았지만, 열어 둘 이유가 없다. 마이그레이션 0002가 `revoke execute on function public.rls_auto_enable() from public, anon, authenticated;`를 한다. 이벤트 트리거가 도는 데는 이 실행 권한이 필요 없다고 알려져 있으나 **적용 뒤 실제로 새 테이블에 RLS가 켜지는지** 롤백되는 SQL(`db/checks/0002_rls_auto_enable_check.sql`)로 확인한다. 설정을 껐다 켜면 함수가 다시 만들어질 수 있으므로(확인하지 않음) 그때는 실행 권한을 다시 조회한다.
  - **확인 쿼리를 `qz_`로 거르지 않는다.** 함수 실행 권한은 `public` 스키마의 모든 함수를 조회하고, `get_advisors`(보안) 전체를 읽는다. `qz_`로만 거르면 Supabase가 만든 객체를 놓친다(REVIEW-LOG 2026-12-06 「qz_로 거른 조회가 rls_auto_enable을 놓침」).
- 확인 방법(보고서 3.3절 4번의 Supabase MCP 대화 화면): 테이블별 `relrowsecurity`, `pg_policies`, `has_table_privilege('anon', ...)`를 조회하고, `has_function_privilege('anon', ...)`는 `public` 스키마의 모든 함수에 대해 조회하며 `get_advisors`(보안)를 함께 본다. 그리고 publishable 키로 `/rest/v1/qz_*`와 `/rest/v1/rpc/qz_*`를 직접 호출해 거부되는지 확인한다.

### 4.2 secret 키 사용 범위

- secret 키 클라이언트는 `lib/supabase/admin.ts` 한 곳에서만 만든다.
- 서버 코드는 `qz_` 함수 호출과, 열을 명시한 조회만 한다. 테이블에 직접 쓰는 코드는 두지 않는다(코드 검토와 시험으로 확인).

## 5. DB 설계

### 5.1 ER 다이어그램

```mermaid
erDiagram
  auth_users ||--o| qz_profiles : "user_id"
  qz_profiles ||--o{ qz_contests : "setter_id"
  qz_contests ||--o| qz_contest_sources : "contest_id"
  qz_contests ||--o{ qz_questions : "contest_id"
  qz_contests ||--o{ qz_attempts : "contest_id"
  qz_profiles ||--o{ qz_attempts : "player_id"
  qz_attempts ||--o{ qz_responses : "attempt_id"
  qz_questions ||--o{ qz_responses : "question_id"

  qz_profiles {
    uuid user_id PK
    text display_name
    text role "setter 또는 player"
  }
  qz_contests {
    uuid id PK
    uuid setter_id FK
    text title
    timestamptz starts_at
    timestamptz ends_at
  }
  qz_contest_sources {
    uuid contest_id PK
    text source_text "출제자 전용"
  }
  qz_questions {
    uuid id PK
    uuid contest_id FK
    text body
    text_array choices "4개"
    smallint correct_choice "1~4"
    boolean approved
    text criterion
    text evidence
    text evidence_source
  }
  qz_attempts {
    uuid id PK
    uuid contest_id FK
    uuid player_id FK
    timestamptz started_at
    timestamptz submitted_at
    smallint score
    int leave_count
    jsonb layout "문항·선택지 섞기"
  }
  qz_responses {
    uuid attempt_id PK
    uuid question_id PK
    smallint choice "1~4"
  }
```

### 5.2 테이블 정의

공고 2.7.3항의 이름은 그대로 쓰고, 필요한 것만 더한다. **더한 테이블과 열은 `README.md`에 명시한다**(공고 3.2절 5번).

| 테이블 | 열(공고 요구 열은 굵게) | 제약 |
|---|---|---|
| `qz_profiles` | **`user_id`**, **`display_name`**, **`role`**, `created_at` | `user_id` 기본 키, `auth.users(id)` 참조(`on delete restrict`). `role in ('setter','player')`. `display_name`은 앞뒤 공백을 자른 길이 1~20 |
| `qz_contests` | **`id`**, **`setter_id`**, **`title`**, **`starts_at`**, **`ends_at`**, `created_at` | `setter_id`는 `qz_profiles` 참조. 제목 길이 1~100이고 공백만이 아님(함수가 앞뒤 공백을 자른 값을 저장). `ends_at - starts_at`이 6분 이상 24시간 이하(검사 제약) |
| `qz_contest_sources`(추가) | `contest_id`, `source_text` | `contest_id` 기본 키이자 `qz_contests` 참조. 길이 20000자 이하 |
| `qz_questions` | **`id`**, **`contest_id`**, **`body`**, **`choices`**, **`correct_choice`**, **`approved`**, `criterion`, `evidence`, `evidence_source`, `created_at` | `choices`는 `text[]`이며 길이 4이고 모든 원소가 공백이 아님. `correct_choice`는 1~4. `approved` 기본값 `false`. 본문 길이 1~500. 길이 상한(2026-12-09 정함): 선택지 하나 200자, `criterion` 300자, `evidence` 1000자, `evidence_source` 300자. 함수는 모두 앞뒤 공백을 자른 값을 저장하고, 공백만인 `criterion`, `evidence`, `evidence_source`는 `null`로 저장한다 |
| `qz_attempts` | **`id`**, **`contest_id`**, **`player_id`**, **`started_at`**, **`submitted_at`**, **`score`**, `leave_count`, `layout` | `(contest_id, player_id)` 고유. `started_at` 기본값 `now()`. `leave_count`는 0 이상. `submitted_at`이 있으면 `started_at` 이상 |
| `qz_responses` | **`attempt_id`**, **`question_id`**, **`choice`** | `(attempt_id, question_id)` 기본 키. `choice`는 1~4 |

- `qz_contest_sources`를 따로 둔 까닭: 자료는 출제자 전용이다(PRD D15). 대회 목록과 대회 화면이 `qz_contests`를 읽을 때 실수로 자료가 딸려 나가는 일을 구조로 막는다.
- `layout`은 응시를 시작할 때 정한 섞기 결과다. 예: `[{"question_id":"…","order":[3,1,4,2]}, …]`. 배열 순서가 문항이 보이는 순서이고, `order`는 그 문항의 선택지가 보이는 순서다(값은 섞기 전 번호). 새로 고침해도 같은 순서가 나온다(PRD FR-24, FR-25).
- `score`는 제출 전에는 `null`이다.
- 지각 여부는 열로 저장하지 않고 `submitted_at - started_at > 제한 시간`으로 계산한다. 한 곳에서만 정의하므로 어긋날 수 없다.
- 상수 함수: `qz_time_limit()`은 `interval '5 minutes'`를 돌려준다. 제한 시간과 정답 공개 지연(종료 시각에 더하는 값)이 같은 값이므로 하나로 둔다.
- 대회 단계(2026-12-09 정함, 모두 DB의 `now()`로 계산하는 `qz_contest_stage(starts_at, ends_at)` 함수가 돌려준다): `now() < starts_at`이면 `upcoming`, `now() <= ends_at`이면 `running`(시작 시각과 종료 시각 정각은 진행 중), `now() < ends_at + qz_time_limit()`이면 `ended`, 그 뒤는 `revealed`(정답 공개 시각 = `ends_at + qz_time_limit()` 정각부터 공개). 5.5절의 응시 가능 조건 `starts_at <= now() <= ends_at`과 같은 경계다.
- 정규화 SQL 함수 `qz_normalize(text)`(2026-12-09 정함): TypeScript의 `trim().replace(/\s+/g, " ")`와 같은 결과를 내도록 공백류를 자바스크립트 `\s`와 같은 집합(`\t\n\v\f\r`, 공백, `U+00A0`, `U+1680`, `U+2000`~`U+200A`, `U+2028`, `U+2029`, `U+202F`, `U+205F`, `U+3000`, `U+FEFF`)으로 이스케이프(`\uXXXX`)를 써서 적고(보이지 않는 글자를 그대로 적으면 SQL Editor에 붙여 넣을 때 바뀔 수 있다. 0005) 연속하는 것을 공백 하나로 접고 양끝의 공백을 자른다(Postgres의 `\s`와 `btrim`은 이 집합과 다를 수 있어 쓰지 않는다). 같은 입력의 두 결과가 같은지 시험한다(TEST-PLAN V·S).
- 보조 함수의 실행 권한: `qz_time_limit`, `qz_contest_stage`, `qz_normalize`, `qz_approval_violations`는 다른 함수가 부르는 도우미이며 `qz_normalize`와 `qz_approval_violations`만 시험을 위해 `service_role`에 실행 권한을 준다(서버 코드는 이 둘을 부르지 않는다). 직접 부를 수 있으려면 그 안에서 부르는 `qz_trim`까지 권한이 닿아야 하므로 두 함수는 `security definer`로 둔다(`qz_normalize`는 0004에서 바꿈). 트리거 함수는 아무에게도 주지 않는다.

### 5.3 트리거

| 대상 | 시점 | 하는 일 | PRD |
|---|---|---|---|
| `qz_profiles` | 변경 전 | `role`, `user_id` 변경을 거부. 삭제도 거부 | FR-3, D5 |
| `qz_contests` | 변경·삭제 전 | `now() >= starts_at`이면 거부(제목, 시각, 삭제 모두). `id`, `setter_id`, `created_at`의 변경도 거부. 시작 시각을 바꾸는 변경은 새 시각이 `now()`보다 뒤여야 함(2026-12-09 추가: 안 그러면 시작 전 수정으로 대회를 바로 시작시킬 수 있다) | FR-7, FR-12 |
| `qz_contests` | 추가 전 | `starts_at <= now()`이면 거부 | FR-7 |
| `qz_contest_sources` | 변경 전 | 대회가 시작했으면 거부. 새 자료에 없는 근거 문장을 가진 승인 문항이 있으면 거부. 대회가 남아 있는 채로 자료만 지우는 것도 거부(대회와 함께 지워질 때만 허용) | FR-12, FR-14 |
| `qz_questions` | 추가·변경·삭제 전 | 대회가 시작했으면 거부(대회가 이미 지워지는 중이면 허용, 대회 삭제의 연쇄). `contest_id` 변경 거부. 추가할 때 `approved=true`면 거부 | FR-11, FR-12 |
| `qz_questions` | 추가·변경 전 | `approved=true`가 되는 행은 승인 조건 4가지를 모두 검사하고 어기면 거부(내용을 고친 승인 문항도 다시 검사) | FR-14 |
| `qz_attempts` | 추가 전 | 출제자 본인의 대회면 거부. 응시자 역할이 아니면 거부 | FR-22 |
| `qz_attempts` | 변경 전 | 제출한 행은 변경 거부. `id`, `started_at`, `contest_id`, `player_id`, `layout` 변경 거부. `leave_count`는 그대로이거나 1 늘어나는 것만 허용(2026-12-11 추가) | FR-27, FR-34 |
| `qz_attempts` | 삭제 전 | 항상 거부(2026-12-11 추가: 지우면 다시 응시할 수 있게 된다) | FR-23 |
| `qz_responses` | 추가 전 | 이미 제출한 응시의 답은 거부(2026-12-11 추가: 제출 뒤에 답을 더 넣는 것도 답안 수정이다) | FR-27 |
| `qz_responses` | 변경·삭제 전 | 항상 거부(한 번 넣으면 고칠 수 없음) | FR-27 |

- 승인 조건 검사는 DB 함수 하나(`qz_approval_violations(question)`)로 만들고 트리거와 화면 안내(어떤 조건이 안 맞는지 알림)가 함께 쓴다. 규칙이 한 곳에만 있게 한다.
  1. 본문이나 선택지에 최상급 표현(「가장」, 「최초」, 「최고」, 「제일」, 「최대」, 「최소」)이 있으면 `criterion`이 공백만이 아닌 글이어야 한다.
  2. `evidence`가 공백만이 아니고, 정규화한 `evidence`가 정규화한 자료에 부분 문자열로 들어 있어야 한다. 정규화는 앞뒤 공백을 자르고 연속 공백(줄바꿈 포함)을 하나로 접는 것이다(PRD D12).
  3. `evidence_source`가 공백만이 아니어야 한다.
  4. 정규화한 선택지 4개가 서로 달라야 한다.
- 정규화는 SQL 함수(`qz_normalize(text)`)와 TypeScript 함수가 같은 규칙을 갖도록 만들고, 같은 입력으로 두 결과가 같은지 시험한다.
- 승인한 문항 수가 20개를 넘는 것은 **승인에서 막지 않고 응시 시작에서만 막는다.** 공고 2.2절 3번이 응시 시작의 조건으로만 적었기 때문이다.

### 5.4 DB 함수

모든 함수는 첫 인자로 호출한 사용자의 번호를 받고(서버 코드가 세션에서 얻은 값), 역할과 소유자를 함수 안에서 다시 확인한다. 거부할 때는 `qz:막힘:<사유>` 꼴의 메시지로 예외를 던진다. 서버 코드가 이 메시지를 `result`의 「막힘: 사유」로 바꾼다.

| 함수 | 하는 일 |
|---|---|
| `qz_create_profile(user, name, role)` | 행이 없을 때만 만든다. 이미 있으면 거부(역할 재선택 불가) |
| `qz_create_contest(setter, title, starts, ends, source)` | 출제자 확인, 시각 규칙 확인, 대회와 자료를 한 번에 만든다 |
| `qz_update_contest(setter, contest, title, starts, ends)` | 소유자 확인. 시작 전에만. 이 함수의 화면은 2단계에 만들지 않는다(채점 순서에 없음). DB 규칙만 먼저 둔다 |
| `qz_delete_contest(setter, contest)` | (2026-12-09 추가) 소유자 확인. 시작 전에만. 자료와 문항도 함께 지운다. **화면은 없다.** 시험으로 만든 시작 전 대회를 정리하려고 둔다(TEST-PLAN 2.3절, C2). `service_role`에 테이블 삭제 권한을 주지 않으려고 함수로 만들었다 |
| `qz_save_source(setter, contest, source)` | 소유자 확인. 시작 전에만 |
| `qz_save_question(setter, contest, question?, body, choices, correct, criterion, evidence, evidence_source)` | 소유자 확인. 새로 만들거나 고친다. 고치면 항상 `approved=false`로 되돌린다 |
| `qz_delete_question(setter, question)` | 소유자 확인. 시작 전에만 |
| `qz_set_approval(setter, question, approve)` | 소유자 확인. 승인할 때는 승인 조건 검사. 어기면 `qz:막힘:문항 N번: 조건 설명`(N은 그 대회 문항을 만든 순서의 번호, 조건이 여럿이면 쉼표로 잇는다)으로 거부한다. 본문은 사유에 싣지 않는다 |
| `qz_contests_public(contest?)` | 대회 목록. `id`, `title`, `starts_at`, `ends_at`, 출제자 표시 이름, 승인 문항 수, 대회 단계(`upcoming`, `running`, `ended`, `revealed`)를 돌려준다. 단계는 `now()`로 계산한다. **단계로 거르지 않고 개수 제한도 두지 않는다**(시작 전, 진행 중, 끝난 대회 전부). 정렬은 시작 시각이 늦은 순, 같으면 번호순. 인자에 대회 번호를 주면(2026-12-09 추가) 그 대회 한 행만 돌려준다(대회 화면의 머리용, 목록과 같은 열이라 규칙이 한 곳에 있다) |
| `qz_start_attempt(player, contest)` | 아래 5.5. 기존 응시 확인이 시각 범위 검사보다 먼저다 |
| `qz_submit_attempt(player, attempt, answers)` | 아래 5.5. 대회 단계와 시각으로 거부하지 않는다 |
| `qz_record_leave(player, attempt)` | 내 응시이고 제출 전일 때만 `leave_count`를 1 올리고 새 값을 돌려준다 |
| `qz_attempt_view(player, contest)` | 내 응시의 문항과 섞인 선택지를 돌려준다(정답 없음). `started_at`, 마감 시각, 서버 현재 시각, 제출 여부를 함께 준다. **대회 단계와 시각을 검사하지 않는다.** 확인하는 것은 내 응시가 있는지뿐이다. 그래서 제한 시간, 종료 시각, 정답 공개 시각이 지난 뒤에도 문항과 선택지가 나온다 |
| `qz_my_answers(player, contest)` | 내 점수와 문항별 행을 돌려준다. 정답 공개 시각 전에는 정답과 맞고 틀림을 계산하지도, 돌려주지도 않는다 |
| `qz_leaderboard(contest)` | 순위표. 아래 5.6 |
| `qz_setter_attempts(setter, contest)` | 소유자 확인. 응시 목록(표시 이름, 시작·제출 시각, 상태, 이탈 횟수) |

출제자가 자기 대회의 문항, 정답, 자료를 보는 조회는 서버 코드가 소유자를 확인한 뒤 열을 명시해 읽는다.

응시 함수의 주고받는 모양(2026-12-11 정함, 마이그레이션 0006). 응답에 없는 값은 DB에서 나가지 않는다.

| 함수 | 돌려주는 값 |
|---|---|
| `qz_start_attempt(p_player, p_contest)` | `jsonb {attempt_id, resumed}` |
| `qz_attempt_view(p_player, p_contest)` | 내 응시가 없으면 `null`. 있으면 `jsonb {attempt_id, started_at, deadline, server_now, submitted_at, score, late, leave_count, questions}`. `questions`는 섞인 순서의 `{question_id, body, choices:[{no, text}]}`이며 **제출한 뒤에는 빈 배열**이다. 정답은 어느 때에도 없다 |
| `qz_submit_attempt(p_player, p_attempt, p_answers)` | `p_answers`는 `jsonb [{question_id, choice}]`. 돌려주는 값은 `jsonb {late, score}` |
| `qz_record_leave(p_player, p_attempt)` | 새 `leave_count`(정수) |
| `qz_my_answers(p_player, p_contest)` | 응시가 없거나 제출 전이면 `null`. 있으면 `jsonb {score, late, revealed, rows}`. `rows`는 섞인 순서의 `{no, body, choice_text, correct_text}`이며 정답 공개 전에는 `body`와 `correct_text`가 `null`이다. 답하지 않은 문항의 `choice_text`는 `null`이다 |
| `qz_leaderboard(p_contest)` | 행 `(rank, display_name, score, elapsed)` |
| `qz_setter_attempts(p_setter, p_contest)` | 행 `(display_name, started_at, submitted_at, status, leave_count)`. `status`는 `in_progress`, `on_time`, `late` |

- 테이블 권한: `service_role`에는 `qz_attempts`의 `select`만 준다(대회 화면이 내 응시의 상태를 읽는다). `qz_responses`에는 아무 권한도 주지 않는다.
- 선택지 섞기는 문항마다 따로 한다. 문항과 상관없는 하위 질의로 만들면 Postgres가 한 번만 계산해 모든 문항이 같은 순서가 될 수 있으므로, 하위 질의가 바깥 문항을 참조하게 쓰고 시험한다.

### 5.5 응시 시작과 제출

`qz_start_attempt(player, contest)`는 한 트랜잭션에서 다음을 한다.

1. 대회가 있는지, 응시자 역할인지 확인한다. 대회의 출제자 본인이면 거부한다.
2. **내 응시가 이미 있으면 새로 만들지 않고 그 응시를 돌려준다**(이어 풀기, 제출을 마쳤어도 마찬가지). 이 확인은 아래 3번(시각 범위)과 4번(문항 수)보다 **먼저** 한다. 그래서 종료 시각이나 제한 시간이 지난 뒤에 불러도 거부하지 않는다. 새로 시작한 것인지 이어 푸는 것인지 구분하는 값을 함께 돌려준다.
3. (새 응시만) `starts_at <= now() <= ends_at`가 아니면 거부한다(양 끝 포함).
4. (새 응시만) 승인 문항이 5개 이상 20개 이하가 아니면 거부한다.
5. 승인 문항을 무작위로 섞고, 문항마다 선택지 순서 `1..4`를 무작위로 섞어 `layout`에 저장하고 응시 행을 만든다.
6. `(contest_id, player_id)` 고유 제약이 동시 요청을 막는다. 동시에 두 번 눌러 한쪽이 제약 위반이 나면 그 응시를 다시 읽어 돌려준다.

이어 푸는 흐름(대회 화면의 「이어 풀기」 링크와 응시 화면)은 `qz_start_attempt`를 거치지 않고 `qz_attempt_view`를 바로 부른다. 그러므로 시각 범위 검사가 재진입을 막을 수 없다. `start-attempt` 단추를 다시 눌렀거나 새로 고침한 경우에는 위 2번이 같은 응시를 돌려준다.

`qz_submit_attempt(player, attempt, answers)`는 한 트랜잭션에서 다음을 한다.

1. 응시 행을 `for update`로 잠근다. 내 응시가 아니면 거부한다.
2. 이미 제출했으면 거부한다(「막힘: 이미 냈음」).
3. `now()`를 한 번만 읽어 `submitted_at`으로 쓴다. `submitted_at - started_at > qz_time_limit()`이면 지각이다.
4. `answers`에서 `layout`에 있는 문항의 답만 받는다. 선택지 번호가 1~4가 아니거나 같은 문항이 두 번 있으면 거부한다. 답하지 않은 문항은 행을 만들지 않고 오답으로 센다.
5. 응답 행을 넣고, 지각이 아니면 정답과 비교해 `score`를 계산한다. 지각이면 `score = 0`이다.
6. `submitted_at`과 `score`를 저장하고 `제출` 또는 `지각`과 점수를 돌려준다.

점수는 클라이언트가 보낸 값을 쓰지 않는다.

`qz_submit_attempt`와 `qz_attempt_view`는 **대회 단계(종료, 정답 공개)와 제한 시간으로 거부하지 않는다.** 확인하는 것은 소유자, 제출 여부, 입력 형식뿐이고, 시각은 지각 여부를 정하는 데만 쓴다. 채점 프로그램이 응시를 시작하고 300초 + 15초쯤 뒤에 응시 화면에서 제출하면 접수되고, `result`는 「지각」으로 시작하며 점수는 0점이다.

### 5.6 순위표

- 포함 조건: `submitted_at is not null`이고 `submitted_at - started_at <= qz_time_limit()`.
- `elapsed = floor(extract(epoch from submitted_at - started_at))`.
- `rank() over (order by score desc, elapsed asc)`를 쓴다. 점수와 `elapsed`가 같으면 같은 순위이고 다음 순위는 건너뛴다(1, 1, 3). 동순위 행은 표시 이름, 응시 번호 순으로 고정한다.
- 돌려주는 열은 `rank`, `display_name`, `score`, `elapsed` 네 가지뿐이다. 사용자 번호와 이메일은 조회 대상이 아니다.

## 6. 규칙 방어선 매트릭스

PRD의 주요 규칙이 어느 층에서 막히는지 정리했다. 보고서의 증거와 시험 계획의 출발점으로 쓴다.

| 규칙 | 화면 | 서버 코드 | DB |
|---|---|---|---|
| 출제자만 대회 개최 | 응시자에게 개최 링크 숨김 | 역할 확인 | `qz_create_contest`의 역할 확인 |
| 자기 대회만 수정 | 남의 대회에 폼 없음 | 소유자 확인 | 함수 안 소유자 확인 |
| 시작 뒤 변경 금지 | 시작 뒤 폼 숨김 | (함수에 위임) | 트리거 |
| 승인 조건 4가지 | 「막힘」 안내 | (함수에 위임) | 트리거 |
| 응시 시각·문항 수 | `start-attempt` 숨김 또는 「막힘」 | (함수에 위임) | `qz_start_attempt` |
| 한 번만 응시 | 이어 풀기 단추로 바뀜 | (함수에 위임) | 고유 제약. 기존 응시 확인이 시각 검사보다 먼저 |
| 제한 시간·종료 시각 뒤에도 재진입과 제출 | 「이어 풀기」 링크가 단계와 무관하게 보임 | (함수에 위임) | `qz_attempt_view`, `qz_submit_attempt`가 단계와 시각으로 거부하지 않음 |
| 출제자 자기 대회 응시 금지 | 단추 숨김 | 역할·소유자 확인 | 함수와 트리거 |
| 5분 제한과 지각 0점 | 남은 시간 표시(0이 되어도 제출 가능) | (함수에 위임) | `qz_submit_attempt`(시각은 지각 판정에만 씀) |
| 제출 한 번, 수정 불가 | 제출 뒤 입력 막음 | (함수에 위임) | 응답 변경 거부 트리거 |
| 정답 공개 전 정답 비공개 | 표시 없음 | 조회 함수가 정답을 안 가져옴 | `qz_my_answers`가 계산하지 않음 |
| 남의 답안 비공개 | 링크 없음 | 사용자 번호는 세션에서만 | 함수 인자로 본인만 |
| 순위표에서 지각·미제출 제외 | — | — | `qz_leaderboard` 조건 |
| 순위표에 이메일 없음 | — | — | 함수가 열을 돌려주지 않음 |
| 역할 불변 | 역할 선택은 한 번 | 프로필 재생성 거부 | 트리거 |
| 시각 칸을 한국 시각으로 읽기 | 「한국 시각」 안내 | `한국시각으로읽기`(7절) | `timestamptz`로 저장 |
| 브라우저의 직접 접근 | — | — | RLS와 권한 회수 |

## 7. 시각 처리

- **저장**: 모든 시각은 `timestamptz`(UTC 기준 저장)다.
- **입력(한국 시각 읽기)**: `lib/time.ts`의 `한국시각으로읽기(값)`가 다음을 한다.
  - `YYYY-MM-DDTHH:mm`(`datetime-local` 형식)이면 `+09:00`을 붙여 읽는다.
  - `YYYY-MM-DDTHH:mm:ss`와 오프셋(`+09:00`, `Z` 등)이 붙은 값은 그 오프셋을 따른다.
  - 형식에 맞지 않거나 없는 날짜(예: 2월 30일)는 거부한다.
  - 서버 프로세스의 시간대 설정에 의존하지 않는다. Vercel에서 서버 시간대가 UTC여도 같은 결과가 나와야 한다. 이 파서는 Vitest로 시험하고, 배포 앱에서도 한 번 확인한다.
- **표시**: `Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul" })`로 보여 준다. 시각 칸 옆에 「한국 시각(KST) 기준」이라고 쓴다.
- **판정**: 응시 가능, 제한 시간, 정답 공개, 시작 뒤 수정 금지는 모두 DB 함수 안에서 `now()`로 한다. TypeScript는 판정하지 않고, DB가 돌려준 대회 단계와 시각을 보여 주기만 한다.
- **남은 시간 표시**: 응시 화면은 서버가 준 마감 시각과 서버 현재 시각의 차이로 남은 시간을 센다. 브라우저 시계가 틀려도 표시가 어긋나지 않는다. 표시용일 뿐이고 강제하지 않는다. 시간이 다 되어도 제출 단추는 살려 두며, 누르면 지각으로 접수한다(PRD FR-29). 응시 화면의 클라이언트 코드는 남은 시간이 0 이하가 되어도 문항, 선택지, 제출 단추를 숨기거나 잠그거나 새로 고침하지 않는다. 대신 「제한 시간이 지났습니다. 지금 내면 지각으로 접수되어 0점입니다」라고 안내한다.

## 8. 인증과 역할

### 8.1 로그인

- **이메일·비밀번호**: 로그인 폼(`login-email`, `login-password`, `login-submit`)이 서버 액션을 부른다. 서버 액션은 `signInWithPassword`를 SSR 클라이언트(publishable 키, 쿠키 연결)로 호출한다. 실패하면 「막힘」이 아니라 일반적인 「로그인 실패」 문구를 보여 준다(어느 쪽이 틀렸는지 알려 주지 않는다).
- **깃허브**: `login-github` 단추는 클라이언트 컴포넌트이며 `signInWithOAuth({ provider: "github", options: { redirectTo: <배포 주소>/auth/callback } })`를 부른다. 깃허브 인증 뒤 `/auth/callback`(라우트 핸들러)이 `exchangeCodeForSession`으로 세션을 만들고 앱으로 돌려보낸다.
- 콜백의 이동 대상(`next`)은 `/`로 시작하고 `//`로 시작하지 않는 상대 경로만 허용한다(열린 리다이렉트 방지).
- Supabase 설정(코드 밖, 보고서 3.3절 7번에 과정을 남긴다)
  - 깃허브 OAuth 앱의 콜백 주소는 Supabase가 알려 주는 `https://<프로젝트ID>.supabase.co/auth/v1/callback`이다.
  - Supabase의 사이트 주소는 Vercel 배포 주소로, 허용 리다이렉트 목록에는 배포 주소와 로컬 개발 주소를 넣는다.
- 채점용 계정은 사용자가 대시보드에서 만든다. 만들 때 「Auto Confirm User」를 켜서 확인 메일 없이 로그인되게 한다(PRD FR-4). 이메일 가입 확인 설정은 켠 채로 두어 임의 가입을 줄인다(15장 5번).

### 8.2 세션

- 쿠키 기반 세션이며 서버가 매 요청마다 `getUser()`로 확인한다. 미들웨어(또는 `proxy`)는 만료가 가까운 세션을 갱신하는 일만 한다. 접근 판정은 미들웨어에 맡기지 않고 각 서버 코드가 한다.
- 로그아웃 단추(`logout`)는 서버 액션으로 세션을 지운다.

### 8.3 첫 로그인 뒤 역할 선택

1. 로그인 직후 서버가 `qz_profiles` 행을 찾는다. 있으면 건너뛰고 첫 화면으로 보낸다(채점용 계정).
2. 없으면 `/profile/setup`으로 보낸다. 이 화면에서 역할(출제자, 응시자)과 표시 이름을 고른다. 표시 이름은 순위표에 공개되므로 별명을 쓰라는 안내를 둔다.
3. `qz_create_profile`이 행을 만든다. 이미 있으면 거부하므로 역할을 다시 고를 수 없다.
4. 프로필이 없는 사용자는 `/profile/setup` 말고 다른 쓰기 화면에 들어가도 서버 액션이 역할이 없다는 이유로 거부한다.

## 9. 화면 설계

### 9.1 화면과 경로

경로와 파일 이름은 프레임워크 규약대로 영문을 쓰고, 화면 문구는 한글이다.

| 경로 | 화면 | 누가 |
|---|---|---|
| `/` | 첫 화면: 로그인 칸(로그아웃 상태), 대회 목록(시작 전, 진행 중, 끝난 대회 전부), 개최 링크(출제자) | 모두 |
| `/login` | 로그인 칸만 있는 화면(첫 화면과 같은 컴포넌트) | 모두 |
| `/auth/callback` | 깃허브 인증 뒤 복귀(화면 없음) | — |
| `/profile/setup` | 역할과 표시 이름 선택 | 프로필 없는 로그인 사용자 |
| `/contests/new` | 대회 개최 폼 | 출제자 |
| `/contests/[id]` | 대회 화면(아래) | 모두(보이는 범위는 역할마다 다름) |
| `/contests/[id]/attempt` | 응시 화면 | 그 대회에 응시한 본인 |

모든 화면의 `layout.tsx` 아래쪽에 `build-sha`(커밋 번호 앞 7자리)와 `submitter`(「1931 김예진」)를 둔다. 로그인하지 않은 첫 화면에도 보인다. 로컬 개발에서 커밋 번호 값이 없으면 「로컬」로 보인다.

### 9.2 대회 화면 `/contests/[id]`

위에서 아래로 다음 영역을 둔다. 영역은 역할과 대회 단계에 따라 나타난다.

1. **머리**: 제목, 시작 시각, 종료 시각(한국 시각), 대회 단계 안내(예정, 진행 중, 종료, 정답 공개), `result`, 목록으로 돌아가는 링크.
2. **출제자 영역**(그 대회의 출제자에게만, 시작 전에는 입력 가능, 시작 뒤에는 읽기만)
   - 자료 칸(`source-text`)과 저장 단추(`source-save`). 출제자 영역의 **맨 위**에 두어 문항 넣기 폼보다 먼저 보이게 한다. 채점 프로그램이 문항을 넣기 전에 여기에 자료를 넣고 `source-save`를 누른다. 저장하면 `result`에 저장했다고 안내하고, 승인 규칙의 근거 문장 판정은 이 저장된 자료로 한다. 자료 폼과 문항 폼은 별개의 폼이며, 한쪽을 저장해도 다른 쪽에 입력해 둔 값이 지워지지 않는다.
   - AI 초안 단추(`ai-draft`). 자료 폼 안에 두고(`formAction`으로 다른 서버 액션을 부른다) 누른 순간의 `source-text` 값이 함께 넘어가게 한다(10.1절 2번).
   - 문항 넣기 폼(정답 번호 칸은 숫자 입력 `type="number"`이고 범위 검사는 브라우저가 아니라 서버·DB가 한다): `question-body`, `question-choice-1`~`4`, `question-correct`, `question-criterion`, `question-evidence`, `question-evidence-source`, `question-save`.
   - 문항 목록(카드): **카드 하나에 문항 하나**를 보여 준다(`<li>` 또는 `<article>` 하나이며, 표로 만들면 행 하나).
     - 카드 안에는 그 문항의 본문을 일반 글 요소(`<p>` 등)에 **전문 그대로** 보인다. 줄이거나 말줄임표로 자르지 않고, 입력 칸의 값으로만 두지 않는다. 선택지 4개, 정답 번호, 판단 기준, 근거 문장, 근거의 출처도 글자로 보인다.
     - 초안 카드에는 **같은 카드 안에** `question-approve`를 둔다. 승인한 문항의 카드에는 `question-approve`를 두지 않고 다른 표지의 승인 취소 단추(`question-unapprove`)를 둔다.
     - 한 카드 안에 다른 문항의 본문을 두지 않는다. 목록 머리말, 요약, 미리보기에도 다른 문항의 본문을 넣지 않는다.
     - 카드를 고치는 폼을 두려면 같은 카드 안에 두며, 폼을 열어도 위의 글자는 그대로 남는다. **2단계에서는 전체를 고치는 폼을 만들지 않는다**(2026-12-09 정함): 고치기 폼의 입력 칸에 `question-body` 같은 표지를 붙이면 화면에 같은 표지가 둘이 되어 채점 프로그램이 칸을 잘못 고를 수 있다. 문항의 글을 바꾸려면 지우고 새로 넣는다. 카드에는 삭제 단추(표지 없음)를 둔다.
     - 예외는 **근거의 출처**다(2026-12-11 추가, REVIEW-LOG 사례 6). AI 초안은 출처가 비어 있어(10.3절) 채울 곳이 없으면 승인할 수 없다. 시작 전의 초안 카드에 「근거의 출처 입력」 칸과 「출처 저장」 단추를 둔다(**표지 없음**). 서버 액션은 소유를 확인해 저장된 문항을 읽고, 출처만 바꿔 `qz_save_question`으로 고친다. 승인한 문항의 카드에는 두지 않는다.
   - 시각 칸(`contest-starts`, `contest-ends`)은 글 칸(`type="text"`)이다(2026-12-09 정함). `datetime-local` 칸은 오프셋이 붙은 값(`2026-12-15T09:00:00+09:00`)을 넣을 수 없어 TEST-PLAN B-08의 두 형식을 모두 시험할 수 없다. 서버가 두 형식을 모두 한국 시각 규칙으로 읽는다(7장). 칸 옆에 「한국 시각(KST) 기준, 예: 2026-12-15T09:00」을 쓴다.
   - 응시 목록: 응시마다 표시 이름, 상태, `leave-count`. 응시가 없으면 「아직 응시가 없습니다」 한 줄.
3. **응시 영역**(응시자에게만)
   - 응시하지 않았고 진행 중이면 `start-attempt`.
   - 응시를 시작하고 제출하지 않았으면 「이어 풀기」 링크(`start-attempt` 표지를 붙이지 않음). 이 링크는 대회 단계(진행 중, 종료, 정답 공개)와 제한 시간에 상관없이 **항상 보인다.**
   - 제출했으면 `my-answers` 영역: `my-score`, 문항마다 `my-answer-row`(`my-choice`, 정답 공개 시각 뒤에만 `correct-choice`).
     - 정답 공개 전의 행에는 **문항 번호와 내가 고른 선택지의 글만** 둔다(2026-12-11 정함). 본문은 공개 뒤에 행에 보인다. 본문에 「정답」 같은 낱말이 있으면 공고 2.6.7항(공개 전 행 안에 둘 수 없는 글)에 걸리기 때문이다. 선택지의 글은 응시자가 고른 값이라 그대로 보인다. 답하지 않은 문항은 `my-choice`에 「답 없음」.
4. **순위표**: 모두에게 보인다. 행마다 `leaderboard-row`와 그 안의 `rank`, `name`, `score`, `elapsed`. 순위표가 대회 화면 안에 있으므로 `leaderboard-link`와 `my-answers-link`는 두지 않는다.

- 금지한 동작은 단추를 숨기거나 누를 수 없게 하는 것을 기본으로 하되, 서버가 거부하면 `result`에 「막힘」을 보여 준다. 승인 단추는 **누를 수 있게 두고** 규칙에 어긋나면 `result`에 「막힘: 사유」를 보여 준다. 사유에는 어떤 문항이고 어느 조건이 안 맞는지 적는다.
- 응시 시작 단추는 대회 단계가 `running`이고 승인 문항 수가 5~20일 때 보인다. 아니면 이유를 글로 보여 주고 단추는 두지 않는다. 서버는 단추 유무와 상관없이 같은 규칙으로 거부한다.
- 문항 본문은 이 화면의 출제자 영역(출제자)과 `my-answers` 영역(응시를 시작한 본인)에서만 나온다. 순위표와 머리 영역에는 문항이 없다.

### 9.3 응시 화면 `/contests/[id]/attempt`

- 서버 컴포넌트가 `qz_attempt_view`로 섞인 문항과 선택지를 가져온다. 응시를 시작하지 않은 사용자가 들어오면 대회 화면으로 돌려보낸다. 제출 전이면 제한 시간, 종료 시각, 정답 공개 시각이 지났는지와 상관없이 문항과 선택지를 그린다.
- 문항 전체를 **한 화면(한 페이지)에 위에서 아래로** 나열한다. 문항을 하나씩 넘기는 「다음」 단추, 탭, 쪽 나누기를 두지 않는다.
- 문항마다 `attempt-question` 요소를 보이는 순서대로 두고, 선택지 4개의 `answer-choice` 요소를 **그 `attempt-question` 요소 안에** 둔다. `answer-choice`는 클릭하면 선택되는 요소(라디오 입력을 감싼 `label`)에 붙인다. 선택지의 값은 **화면 위치(1~4)**다. 섞기 전 번호는 브라우저에 보내지 않는다(정답이 한 번호에 몰리면 번호만으로 맞힐 수 있다). 제출을 받은 서버 코드가 그 응시의 섞기 결과로 위치를 원래 번호로 되돌려 `qz_submit_attempt`에 넘기며, 응시에 없는 문항이나 1~4가 아닌 값은 「막힘」이다.
- 맨 아래에 `submit-answers`. 제출하면 서버 액션이 `result`를 돌려주고 같은 화면에 보여 준다. 제출 뒤에는 입력을 잠그고 대회 화면으로 가는 링크를 둔다.
- 이미 제출한 응시에 다시 들어오면 입력 없이 제출 결과(`제출` 또는 `지각`과 점수)와 대회 화면 링크만 보여 준다.
- `submit-answers`는 화면의 클라이언트 코드가 준비되기 전에는 누를 수 없고, 준비된 뒤에는 시간과 상관없이 누를 수 있다(2026-12-11 정함: 준비 전에 누르면 브라우저가 주소에 값을 붙여 다시 여는 일이 생긴다). 제출이 거부되거나 실패해도 고른 답은 그대로 남는다.
- 남은 시간, 이탈 횟수 안내(「응시 화면을 N번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」)를 위쪽에 둔다. 응시자 화면의 이 문구에는 `leave-count` 표지를 붙이지 않는다(출제자 화면의 표지와 섞이지 않게).
- 답은 제출할 때 한 번에 서버로 보낸다. 서버에 임시 저장하지 않는다. 새로 고침으로 선택이 사라지지 않도록 브라우저의 `sessionStorage`에만 임시로 보관한다(서버 규칙과 무관한 편의 기능).

### 9.4 안내와 되돌아가기

- 모든 화면 위쪽에 첫 화면으로 가는 링크와 로그인한 사용자의 표시 이름과 역할, 로그아웃 단추를 둔다.
  - 위쪽 안내는 공통 레이아웃에 있다. 서버 액션의 `redirect`는 화면 안에서 이동하므로 **공통 레이아웃은 저절로 다시 그려지지 않는다.** 쿠키를 쓰는 액션(로그인, 로그아웃)은 Next.js가 레이아웃까지 다시 그리지만, 쿠키를 쓰지 않으면서 위쪽에 보이는 값을 바꾸는 액션(프로필 만들기)은 이동하기 전에 `revalidatePath("/", "layout")`를 부른다(2026-12-08 결함, REVIEW-LOG. 시험은 TEST-PLAN E-01).
- 첫 화면 대회 목록은 대회마다 제목, 시각, 단계를 보여 주고 `contest-link`로 대회 화면에 간다. 시작 전, 진행 중, 끝난 대회를 모두 보여 주며, 대회가 50개여도 한 화면에 모두 보인다. 쪽 나누기, 「더 보기」 단추, 개수 제한, 안쪽 스크롤 상자, 접힌 영역, 보이는 것만 그리는 가상화를 쓰지 않는다. 목록 조회에는 `limit`나 `range`를 두지 않는다. Supabase API의 기본 최대 행 수는 보통 1000행이라 50개는 걸리지 않지만, 구현할 때 설정값을 확인한다.
- 사용 순서 안내: 출제자는 「대회 만들기 → 자료 넣기 → 문항 넣기 → 승인하기」, 응시자는 「대회 고르기 → 응시하기 → 제출하기 → 순위표 보기」를 **로그아웃 상태의 첫 화면에만** 짧게 쓴다. 로그인한 첫 화면과 대회 화면에는 두지 않는다(2026-12-11 실제 앱에 맞춰 바꿈, REVIEW-LOG).

### 9.5 채점용 표지 배치

| 표지 | 위치 |
|---|---|
| `login-email`, `login-password`, `login-submit`, `login-github` | 첫 화면과 `/login`의 로그인 칸 |
| `logout` | 공통 위쪽 영역(로그인 상태) |
| `contest-new` | 첫 화면(출제자) → `/contests/new` |
| `contest-title`, `contest-starts`, `contest-ends`, `contest-save` | `/contests/new` |
| `contest-link` | 첫 화면 대회 목록 |
| `source-text`, `source-save`, `ai-draft` | 대회 화면 출제자 영역 |
| `question-body`, `question-choice-1`~`4`, `question-correct`, `question-criterion`, `question-evidence`, `question-evidence-source`, `question-save`, `question-approve` | 대회 화면 출제자 영역 |
| `leave-count` | 대회 화면 출제자 영역의 응시 목록 |
| `start-attempt` | 대회 화면 응시 영역(새 응시를 시작할 때만) |
| `attempt-question`, `answer-choice`, `submit-answers` | 응시 화면 |
| `result` | 대회 화면 머리, 응시 화면, 로그인·프로필 설정·개최 화면(화면마다 1개) |
| `my-answers`, `my-score`, `my-answer-row`, `my-choice`, `correct-choice` | 대회 화면 응시 영역 |
| `leaderboard-row`, `rank`, `name`, `score`, `elapsed` | 대회 화면 순위표 |
| `build-sha`, `submitter` | 공통 아래쪽 영역 |

- 표지 이름은 한 곳(`lib/testids.ts`)의 상수로 정의해 철자 오타를 막고, 공고 2.6.11항의 점검 코드를 화면마다 실행해 확인한다.
- `result` 표시는 한 화면에 하나만 두고, 화면 안의 여러 폼이 함께 쓰는 클라이언트 컴포넌트(결과 컨텍스트)로 갱신한다. 문구는 「제출」, 「지각」, 「막힘」, 「실패」로 시작하고 `:` 뒤에 설명을 쓴다.

## 10. AI 문항 초안

### 10.1 흐름

1. 출제자가 `ai-draft`를 누르면 서버 액션이 로그인, 출제자 역할, 대회 소유, 대회 시작 전 여부를 확인한다. 시작한 대회에서는 「막힘」이다.
2. 자료(`source-text`의 현재 입력값)를 저장하고, 비어 있으면 「막힘: 자료를 먼저 넣으세요」.
3. `lib/ai.ts`가 오픈라우터를 부른다(10.2). 성공하면 문항 5개 안팎을 초안(`approved=false`)으로 `qz_save_question`을 통해 저장하고 `result`에 「초안 5개를 만들었습니다」처럼 안내한다. 공고가 첫 낱말을 정한 것은 제출, 지각, 막힘, 실패의 4가지 상황뿐이므로 성공 안내는 자유롭게 쓴다.
4. 실패하면 `result`에 「실패: …」를 보여 주고 손으로 넣는 칸을 안내한다. 손으로 넣는 칸은 항상 화면에 있다.

### 10.2 모델 선택과 호출(PRD FR-17)

- 모델 목록은 오픈라우터의 공개 모델 목록(`GET /api/v1/models`)에서 가져와 메모리에 몇 분 보관한다. 목록 조회 자체가 실패하면 마지막으로 성공한 목록이나 코드 안의 기본 후보 목록을 쓴다.
- 후보는 이름 끝이 `:free`이고 출력이 텍스트뿐이고 입력에 텍스트가 들어 있는 모델만 쓴다(입력에 이미지나 영상이 함께 들어가도 된다. 첫 후보가 그런 모델이다). 이미지를 만드는 모델과 유료 모델은 뺀다.
- 시도 순서: 목록에 있으면 `nvidia/nemotron-3.5-super-vl:free`를 먼저, 그다음 목록의 나머지 순서대로 **최대 4개**까지 시도한다. 목록에 없는 모델은 시도하지 않는다(404 방지).
- 오류 처리
  - 429: 짧게(1~2초) 기다린 뒤 **같은 모델에 한 번만** 다시 시도하고, 또 429이면 다음 모델로 간다.
  - 404나 5xx, 타임아웃, 응답 형식 오류: 곧바로 다음 모델로 간다.
  - 4개를 모두 쓰고도 실패하면 「실패」다.
- 시간 예산: 서버 액션 파일에 `maxDuration`을 지정하고, 전체 호출이 그 안에 끝나도록 시도마다 남은 예산과 단일 시도 상한 중 작은 값을 타임아웃으로 쓴다. 현재 값: 대회 화면 `export const maxDuration = 60`, 전체 예산 50초, 시도마다 35초 이하(타이머는 응답 본문을 다 읽을 때까지 건다. 실제 무료 모델이 14~30초 걸려 20초에서 올림, 2026-12-11)(서버 액션은 이를 부르는 페이지의 값을 따른다). Vercel 요금제가 60초를 허용하는지는 배포 뒤에 확인한다(15장 8번).
- 키는 `process.env.OPENROUTER_API_KEY`로만 읽는다. 앞뒤 공백, 줄바꿈, BOM은 떼고 쓴다. 키 값, 요청 헤더, 모델 응답 전체, 오류 메시지를 로그에 남기지 않는다(fetch의 오류 메시지에 머리글 값이 들어갈 수 있다).
- 실패 원인은 화면 문구와 서버 로그에 구분해 남긴다(2026-12-11 추가, REVIEW-LOG 사례 7). 화면에는 「실패: <이유>. …」로 보인다.
  - 키가 없음: 「AI를 쓸 수 없습니다(키가 설정되지 않음)」(호출하지 않음)
  - 키에 쓸 수 없는 글자(영문, 숫자, 기호가 아닌 것): 「AI 키에 쓸 수 없는 글자가 있습니다(OPENROUTER_API_KEY를 다시 넣으세요)」(호출하지 않음)
  - 401: 「AI 키가 거부되었습니다(OpenRouter 응답 401)」(다른 모델을 시도하지 않음)
  - 그 밖: 「AI 응답을 쓸 수 없었습니다(원인: 응답 429, 시간 초과, 연결 오류, 응답 형식 오류)」처럼 시도한 모델들의 원인을 겹치지 않게 모두 적는다. 전체 예산을 다 쓰면 앞부분이 「AI 응답 시간이 지났습니다」가 된다.
  - 로그는 실패 한 건에 한 줄이며 모델별 원인, 걸린 시간, 키 모양이 이상한지(예·아니오)를 적는다.

### 10.3 프롬프트와 출력 검증

- 프롬프트는 5장 `CLAUDE.md`의 문항 작성 규칙에서 이 과제에 맞는 것을 옮겨 쓴다. 정답이 유일해야 하고, 최상급 표현에는 기준과 시점을 밝히고, 보기 4개가 서로 달라야 하고, 부정문과 「모두 맞음」류 보기를 쓰지 않는다. 그리고 **근거 문장은 자료에서 글자 그대로 옮기고, 출처는 지어내지 말라**고 적는다.
- 모델에게 JSON(문항 배열: 본문, 선택지 4개, 정답 번호, 판단 기준, 근거 문장)을 요구한다. 응답에서 JSON을 꺼내 형식을 직접 검사한다(필수 칸, 선택지 4개, 정답 1~4, 길이 상한).
- 자료는 모델에 보낼 때 최대 8000자로 자른다(자른 사실을 안내한다). 저장은 전체를 한다.
- **근거의 출처 칸은 AI가 채우지 않는다.** 모델이 출처를 지어낼 수 있기 때문이다. 출제자가 직접 채워야 승인할 수 있다.
- AI 응답은 신뢰하지 않는다. 형식을 통과한 문항도 초안으로만 저장하고, 승인 단계의 규칙을 그대로 거친다. 화면에는 텍스트로만 보여 준다.

## 11. 화면 이탈 기록

- 응시 화면의 클라이언트 컴포넌트가 `visibilitychange`(숨김)와 창의 `blur`를 듣는다. 하나의 이탈에서 두 이벤트가 겹쳐도 한 번만 세도록 「이탈 중」 표지를 둔다. 화면이 다시 보이고 포커스를 되찾으면 표지를 푼다.
- 새로 고침으로 문서가 내려갈 때도 화면이 `hidden`이 된다. 새로 고침은 「다른 탭이나 창으로 옮겨 감」이 아니므로, 이탈 신호를 받으면 0.5초 뒤에 기록을 보낸다. 그 전에 문서가 내려가면 타이머도 없어져 보내지 않는다. 탭이나 창을 옮기면 문서가 남아 있으므로 그대로 센다.
- 이 방식의 한계: 응시 탭을 닫거나, 책갈피나 뒤로 가기처럼 창의 포커스를 옮기지 않고 같은 탭에서 다른 주소로 가는 것은 세지 않는다(브라우저가 문서를 보관했다가 되살리면 그때 셀 수 있다). 주소 칸을 눌러 입력하는 것은 `blur`가 먼저 오므로 0.5초 넘게 머무르면 센다.
- 이탈이 일어나면 서버 액션 `이탈기록`을 부르고, 돌아온 값으로 안내 문구를 갱신한다. 호출이 실패하면 돌아온 뒤 한 번 다시 보낸다.
- 서버 쪽 규칙: 내 응시이고 제출 전일 때만 1씩 올린다. 값을 지정하거나 줄이는 방법은 없다(PRD FR-34). 서버 액션은 Next.js가 요청 출처를 확인한다.
- 이 횟수는 점수와 순위표에 쓰지 않는다. 출제자 응시 목록의 `leave-count`로만 보인다.

## 12. 코드 구조와 작성 규칙

```
src/
  app/
    layout.tsx                   공통 레이아웃(위쪽 안내, 아래쪽 build-sha·submitter)
    page.tsx                     첫 화면
    login/page.tsx
    auth/callback/route.ts       깃허브 인증 복귀
    auth/actions.ts              로그인, 로그아웃, 프로필 만들기의 서버 액션
    profile/setup/page.tsx
    contests/new/page.tsx
    contests/[id]/page.tsx
    contests/[id]/attempt/page.tsx
  proxy.ts                       세션 갱신(8.2절)
  components/
    site-header.tsx              공통 위쪽 안내(9.4절)
    login-panel.tsx              로그인 칸(첫 화면과 /login)
    profile-setup-form.tsx       역할과 표시 이름 폼
  lib/
    supabase/server.ts           SSR 클라이언트(publishable 키, 쿠키)
    supabase/admin.ts            secret 키 클라이언트(server-only)
    supabase/browser.ts          깃허브 로그인 시작용 클라이언트
    auth.ts                      로그인 사용자와 역할 얻기
    contests.ts                  qz_ 함수 호출과 열을 명시한 조회
    time.ts                      한국 시각 읽기와 표시
    normalize.ts                 승인 조건용 정규화(SQL과 같은 규칙)
    ai.ts                        오픈라우터 호출
    result.ts                    result 문구 만들기, DB 예외 → 「막힘」 변환
    redirect.ts                  로그인 뒤 이동 경로 검사(8.1절, 열린 리다이렉트 방지)
    testids.ts                   data-testid 상수
db/
  migrations/                    적용한 SQL을 번호순으로 보관
  checks/                        실행 뒤 전부 롤백되는 확인용 SQL(SQL Editor에서 사용자가 실행, 데이터를 바꾸지 않음)
  schema.sql                     마감 판(Supabase MCP로 내보낸 것)
tests/                           Playwright 시험과 SQL 시험(문서로 분류됨, 14.1절)
(순수 함수 시험은 소스 옆에 `*.test.ts`로 둠)
```

- **언어 규칙**: 새로 쓰는 TypeScript의 변수명, 함수명, 주석, 화면 문구는 한글이다. 외부 라이브러리와 API 이름, 프레임워크가 영문을 요구하는 곳(`page.tsx`, `route.ts`, 폴더 경로, 환경 변수 이름), 공고가 정한 테이블·열 이름, DB 객체 이름(함수, 트리거)은 영문이다. SQL의 주석은 한글로 쓴다(15장 1번).
- **마이그레이션**: 개발 중에는 `db/migrations/NNNN_이름.sql`로 적용한다. 마감 전에 Supabase MCP나 클로드에게 현재 테이블, 제약, 정책, 함수를 SQL로 내보내게 해 `db/schema.sql`을 만든다(공고 2.7.2항).
- **시험 가능성**: 순수 함수(`time.ts`, `normalize.ts`, 오류 변환, 순위 계산이 필요하면 그 부분)는 Vitest로 시험한다. DB 규칙은 SQL로 직접 호출해 시험한다(예: 응시 시작 경계, 제출 경계 300초, 중복 응시, 종료 시각과 정답 공개 시각 뒤에 기존 응시로 `qz_start_attempt`를 불러도 같은 응시가 돌아오는지, 시작 후 300초 + 15초 제출이 지각 0점으로 접수되는지). 배포 앱은 Playwright로 시험하며, 채점 순서(자료 입력과 저장 → 문항 저장 → 초안 카드에서 승인 → 응시 → 제출)와 대회 50개 목록, 응시 화면의 문항 전체 표시와 `answer-choice` 위치도 함께 시험한다.

## 13. 오류 처리

| 상황 | 화면 |
|---|---|
| 로그인하지 않은 사람이 쓰기 요청 | 「막힘: 로그인이 필요합니다」 |
| 역할이 맞지 않음 | 「막힘: 출제자만 할 수 있습니다」 등 |
| DB 함수의 `qz:막힘:사유` | 「막힘: 사유」 |
| 입력 형식 오류 | 「막힘: 입력을 확인하세요(칸 이름)」 |
| 제한 시간 뒤 제출 | 「지각: 제한 시간이 지나 0점으로 기록했습니다」 |
| 제한 시간 안 제출 | 「제출: 점수 N점」 |
| AI 실패 | 「실패: AI 초안을 만들지 못했습니다. 아래 칸에 직접 입력하세요」 |
| 예상 못 한 서버 오류 | 「실패: 잠시 뒤 다시 시도하세요」. 상세 원인은 서버 로그에만 남기고 화면에는 내지 않는다 |
| 화면을 그리다 난 오류(서버 컴포넌트) | `src/app/error.tsx`(2026-12-09 추가)가 「실패: 잠시 뒤 다시 시도하세요」와 다시 시도 단추를 보인다. 이 설치 버전(Next.js 16.5)의 `error.tsx`는 다시 시도 함수의 이름이 `reset`이 아니라 `retry`다(`node_modules/next/dist/docs/app/api-reference/file-conventions/error.md`). 오류 메시지와 `digest`는 화면에 싣지 않는다. 이 화면에도 `result`를 하나만 둔다 |

- 오류 메시지에 SQL, 테이블 이름, 키, 스택을 싣지 않는다.

## 14. 배포와 운영

- Vercel 프로젝트 설정: 환경 변수 4개(2장)를 Production과 Preview에 넣는다. 시스템 환경 변수 노출을 켠다.
- 응답 헤더: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, 프레임 삽입 금지(`frame-ancestors 'none'`)를 `next.config`에 둔다. 사용자별 화면은 캐시하지 않는다(동적 렌더링).
- 마감 뒤에는 코드, DB 정의, Vercel 설정을 바꾸지 않는다. 마감 전에 DB가 일시정지되지 않았는지 확인한다(PRD OPS-2, OPS-3). 마감 뒤에 바꾸면 앱 점수가 최저점이 되는 파일의 범위는 14.1절을 따른다.

### 14.1 마감 전 최종 확정할 파일(공고 3.2절 1번, PRD 5.5절)

- **앱 코드** = 문서를 뺀 모든 파일. 마감 뒤에 바꾸면 앱 점수가 -11점이 된다. **문서** = 어느 폴더든 `*.md`, 저장소 맨 위의 `docs/`, `report/`, `.claude/`, `tests/`, 그리고 `*.test.*`, `*.spec.*`. 저장소 맨 위의 폴더만 문서로 본다.
- 이 설계의 파일을 나누면 아래와 같다.

| 분류 | 파일과 폴더 |
|---|---|
| 앱 코드(마감 전 확정) | `src/**`, `public/**`, `db/**`(`schema.sql`과 `migrations/*.sql`), `package.json`, 잠금 파일, `next.config.*`, `tsconfig.json`, 린트 설정, `.gitignore`, `.env.example`, `vitest.config.*`, `playwright.config.*`, `vercel.json`과 `.github/**`(만들었다면) |
| 문서(마감 뒤에도 앱 코드로 보지 않음) | `docs/**`, `report/**`, `.claude/**`, `tests/**`, `*.md`(`README.md`, `CLAUDE.md` 포함), `*.test.*`, `*.spec.*` |

- 배치 원칙
  - 시험 코드는 `tests/` 폴더나 `*.test.*`, `*.spec.*` 이름으로만 둔다. 시험 도구의 설정 파일은 설정 파일이므로 앱 코드다.
  - `db/`는 문서 폴더가 아니다. `db/migrations/*.sql`도 앱 코드이므로 마지막 DB 변경과 `db/schema.sql` 내보내기를 마감 전에 끝낸다.
  - `src/` 아래에 `docs` 같은 이름의 폴더를 만들지 않는다. 저장소 맨 위가 아니면 문서로 보지 않는다(예: `app/docs/page.tsx`는 앱 코드).
  - 마감 뒤에 고칠 수도 있는 설명은 `*.md`나 `docs/`, `report/`에 둔다. 단, 마감 뒤 `main` 커밋은 문서여도 총점 -5이다.
- 마감 전 확정 순서
  1. 앱 코드 변경을 멈춘다. `db/schema.sql`을 Supabase MCP로 마지막으로 내보내고, `.env.example`에 값이 없는지 확인한다.
  2. Vercel 환경 변수와 설정, Supabase의 테이블, 제약, 정책도 이때 확정한다(3.2절 1번의 ②, ③).
  3. PRD 5.5절의 점검 명령을 실행해 앱 코드 목록을 확인한다.
  4. 문서(보고서 PDF, `README.md`)를 끝내고 커밋한 뒤 `final` 태그를 붙여 푸시한다.
  5. 마감 뒤에는 `main`에 커밋하지 않는다.
- 이 목록은 `docs/PLAN.md`와 마감 체크리스트를 만들 때 그대로 옮긴다.

## 15. 확정한 설계 결정과 한계

아래는 공고나 PRD가 정하지 않아 기본값을 둔 것이며, 1~8번은 2026-12-03에, 9번은 2026-12-05에 사용자가 그대로 확정했다.

| 번호 | 항목 | 기본값 |
|---|---|---|
| 1 | 언어 규칙의 적용 범위 | TypeScript 식별자와 주석, 화면 문구는 한글. DB 함수·트리거 이름과 URL·파일 경로는 영문. 공고의 테이블·열 이름이 영문이고 프레임워크 규약이 영문이라서 맞췄음 |
| 2 | 답하지 않은 문항이 있어도 제출 | 허용. 답하지 않은 문항은 오답으로 세고 응답 행을 만들지 않음 |
| 3 | AI 초안 개수 | 한 번에 5개 안팎 |
| 4 | 순위표와 내 답안을 대회 화면 안에 둠 | 별도 링크(`leaderboard-link`, `my-answers-link`)는 두지 않음 |
| 5 | 이메일 가입 확인 설정 | 켠 채로 두고, 채점용 계정은 대시보드에서 「Auto Confirm User」로 만듦 |
| 6 | 응시 중 답안의 서버 임시 저장 | 하지 않음. 브라우저 `sessionStorage`에만 임시 보관 |
| 7 | 승인 문항 20개 초과 | 승인은 막지 않고 응시 시작에서만 막음(공고 문구 그대로) |
| 8 | Vercel 함수 제한 시간과 AI 시간 예산 | 요금제의 한도를 확인한 뒤 정함. 확인 전에는 숫자를 고정하지 않음 |
| 9 | 시험 코드의 위치(2026-12-05 추가, 같은 날 사용자가 확정) | 순수 함수 시험은 `*.test.ts`, 배포 앱과 SQL 시험은 `tests/`에 둠. 마감 뒤에 바꿔도 문서로 분류되게 하려는 것임(공고 3.2절 1번) |

한계(해결하지 못할 수 있는 것):

- 다른 기기로 검색하는 것은 막을 수 없다(공고 1.2). 제한 시간, 순서 섞기, 이탈 기록으로 줄일 뿐이다.
- 로그인 시도나 요청 횟수를 제한하는 장치는 두지 않는다. Vercel과 Supabase의 기본 보호에 기댄다. 이것은 마감까지 해결하지 못한 문제로 보고서에 적을 수 있다.
- 시작 시각을 사이에 둔 동시 요청은 순서를 세우지 않는다(2026-12-11 추가). 「시작 전」 판정의 `now()`는 트랜잭션이 시작한 시각이고 `qz_start_attempt`는 대회 행을 읽을 때 잠그지 않는다. 그래서 시작 시각 직전에 보낸 출제자의 수정이 시작 시각 뒤에 저장되고, 같은 순간의 첫 응시는 수정 전 문항으로 만들어질 수 있다. 코드를 읽어 찾았고 재현하지는 않았다. 고치지 않고 해결하지 못한 문제로 보고서에 적는다.
- Supabase의 유출 비밀번호 검사는 꺼져 있고 켜지 못한다(2026-12-11 추가). `get_advisors`(보안)의 경고 `auth_leaked_password_protection`이다. 공식 문서에 따르면 이 검사는 Pro 요금제부터 쓸 수 있는데 이 프로젝트는 무료 요금제를 전제로 한다. 그래서 이메일·비밀번호 계정이 유출된 비밀번호를 써도 걸러지지 않는다. 설정은 바꾸지 않고 해결하지 못한 문제로 보고서에 적는다(근거 `report/evidence/stage4-leaked-password/`).
- 첫 후보 모델이 지금도 무료 목록에 있는지는 키를 발급받은 뒤에야 확인할 수 있다(PRD R1).
