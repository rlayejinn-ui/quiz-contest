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
| 실제 테이블에서 `Dxtm`이 붙는지 | **고친 뒤의 상태는 확인함**(2026-12-06 16:19 +0900, 읽기 전용 조회): `qz_profiles`의 `relacl`이 `{postgres=arwdDxtm/postgres,service_role=r/postgres}`이고 `anon`, `authenticated`는 권한이 없으며 `service_role`은 `select`뿐이다. 쿼리와 결과는 아래 「0001 적용 뒤 읽기 전용 확인」. **고치기 전 상태는 재현할 수 없다**(0001이 기본 권한을 먼저 회수하므로 실제 테이블에서 `Dxtm`이 붙은 모습을 볼 수 없다). 그 부분은 기본 권한 정의에서 나온 추론으로 남는다 |

### 고친 곳

- 마이그레이션 `db/migrations/0001_profiles.sql`: 커밋 `394dfb8`(2026-12-06 16:07:27 +0900). 기본 권한을 `alter default privileges for role postgres in schema public revoke all ...`로 회수하고, `qz_profiles`에서 `anon`, `authenticated`, `service_role`의 권한을 모두 회수한 뒤 `service_role`에 `select`만 준다. 쓰기는 `security definer` 함수가 한다. 2026-12-06에 사용자가 SQL Editor에서 적용했고(Success), 읽기 전용 조회로 파일과 같음을 확인했다(아래 「0001 적용 뒤 읽기 전용 확인」).
- 문서 `docs/DESIGN.md` 4.1절: 커밋 `a54f0a3`(2026-12-06 16:10:45 +0900). 틀린 전제를 고치고 조회 사실과 회수 순서를 적었다.
- **순서 위반을 밝힌다**: `CLAUDE.md`는 문서와 다르게 만들어야 하면 코드를 고치기 전에 문서부터 고치라고 하는데, 이 건은 코드(`394dfb8`)를 먼저 커밋하고 문서(`a54f0a3`)를 3분 뒤에 고쳤다. 문서 오류를 코드를 쓰던 중에 찾았기 때문이다. 이 기록(REVIEW-LOG)은 그 뒤에 쓴다.
- 두 커밋은 이 기록을 처음 쓸 시점에는 푸시하지 않았다. 이후 사용자의 요청으로 `aa43f86`까지 푸시했다(`5df556f..aa43f86`).

### 0001 적용 뒤 읽기 전용 확인(실제 테이블)

- 사용자가 2026-12-06에 SQL Editor에서 0001을 실행해 Success를 확인했다. 사용자가 다시 실행했을 때는 `qz_profiles already exists` 오류가 났고, 이미 있으므로 정상이다. 클로드는 DB에 쓰지 않고 읽기 전용 `execute_sql`로만 조회했다(연결은 `transaction_read_only = on`).
- 같은 세션(제목 「PLAN 7.1절 진행」, `local_a7a7c968-837b-47ee-961f-49088a3613ef`)의 조회 시각: 2026-12-06 16:19:12~16:19:27 +0900(도구 호출 시각, 대화 기록의 타임스탬프). 호출마다의 시각은 아래에 적었다.
- 쿼리와 결과는 세션 기록에서 스크립트로 그대로 옮겼다. 결과의 `<untrusted-data-…>` 경계 안쪽 JSON 원문이다.

#### 조회 1. 컬럼 (호출 2026-12-06 16:19:12 +0900)

```sql
select column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema = 'public' and table_name = 'qz_profiles' order by ordinal_position;
```

```json
[{"column_name":"user_id","data_type":"uuid","is_nullable":"NO","column_default":null},{"column_name":"display_name","data_type":"text","is_nullable":"NO","column_default":null},{"column_name":"role","data_type":"text","is_nullable":"NO","column_default":null},{"column_name":"created_at","data_type":"timestamp with time zone","is_nullable":"NO","column_default":"now()"}]
```

#### 조회 2. 제약 (호출 2026-12-06 16:19:12 +0900)

```sql
select conname, contype, pg_get_constraintdef(oid) as 정의 from pg_constraint where conrelid = 'public.qz_profiles'::regclass order by conname;
```

```json
[{"conname":"qz_profiles_display_name_len_chk","contype":"c","정의":"CHECK ((((char_length(display_name) >= 1) AND (char_length(display_name) <= 20)) AND (display_name = btrim(display_name))))"},{"conname":"qz_profiles_pkey","contype":"p","정의":"PRIMARY KEY (user_id)"},{"conname":"qz_profiles_role_chk","contype":"c","정의":"CHECK ((role = ANY (ARRAY['setter'::text, 'player'::text])))"},{"conname":"qz_profiles_user_id_fkey","contype":"f","정의":"FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT"}]
```

#### 조회 3. RLS와 테이블 권한(relacl) (호출 2026-12-06 16:19:14 +0900)

```sql
select c.relname, c.relrowsecurity as rls_켬, c.relforcerowsecurity as rls_강제, c.relowner::regrole as 소유자, c.relacl::text as 테이블권한, (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'qz_profiles') as 정책수 from pg_class c where c.oid = 'public.qz_profiles'::regclass;
```

```json
[{"relname":"qz_profiles","rls_켬":true,"rls_강제":true,"소유자":"postgres","테이블권한":"{postgres=arwdDxtm/postgres,service_role=r/postgres}","정책수":0}]
```

#### 조회 4. 역할별 테이블 권한(has_table_privilege) (호출 2026-12-06 16:19:14 +0900)

```sql
select r.rolname as 역할, p.priv as 권한, has_table_privilege(r.rolname, 'public.qz_profiles', p.priv) as 있음 from (values ('anon'), ('authenticated'), ('service_role')) as r(rolname) cross join (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) as p(priv) order by r.rolname, p.priv;
```

```json
[{"역할":"anon","권한":"delete","있음":false},{"역할":"anon","권한":"insert","있음":false},{"역할":"anon","권한":"references","있음":false},{"역할":"anon","권한":"select","있음":false},{"역할":"anon","권한":"trigger","있음":false},{"역할":"anon","권한":"truncate","있음":false},{"역할":"anon","권한":"update","있음":false},{"역할":"authenticated","권한":"delete","있음":false},{"역할":"authenticated","권한":"insert","있음":false},{"역할":"authenticated","권한":"references","있음":false},{"역할":"authenticated","권한":"select","있음":false},{"역할":"authenticated","권한":"trigger","있음":false},{"역할":"authenticated","권한":"truncate","있음":false},{"역할":"authenticated","권한":"update","있음":false},{"역할":"service_role","권한":"delete","있음":false},{"역할":"service_role","권한":"insert","있음":false},{"역할":"service_role","권한":"references","있음":false},{"역할":"service_role","권한":"select","있음":true},{"역할":"service_role","권한":"trigger","있음":false},{"역할":"service_role","권한":"truncate","있음":false},{"역할":"service_role","권한":"update","있음":false}]
```

#### 조회 5. 트리거 (호출 2026-12-06 16:19:15 +0900)

```sql
select tgname, tgenabled, pg_get_triggerdef(oid) as 정의 from pg_trigger where tgrelid = 'public.qz_profiles'::regclass and not tgisinternal;
```

```json
[{"tgname":"qz_profiles_guard","tgenabled":"O","정의":"CREATE TRIGGER qz_profiles_guard BEFORE DELETE OR UPDATE ON public.qz_profiles FOR EACH ROW EXECUTE FUNCTION qz_profiles_guard()"}]
```

#### 조회 6. 함수와 실행 권한 (호출 2026-12-06 16:19:16 +0900)

```sql
select p.proname, pg_get_function_identity_arguments(p.oid) as 인자, pg_get_function_result(p.oid) as 반환, p.prosecdef as security_definer, p.proconfig::text as 설정, p.proowner::regrole as 소유자, p.proacl::text as 함수권한, has_function_privilege('anon', p.oid, 'execute') as anon_실행, has_function_privilege('authenticated', p.oid, 'execute') as authenticated_실행, has_function_privilege('service_role', p.oid, 'execute') as service_role_실행 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'qz\_%' order by p.proname;
```

```json
[{"proname":"qz_create_profile","인자":"p_user uuid, p_name text, p_role text","반환":"text","security_definer":true,"설정":"{\"search_path=public, pg_temp\"}","소유자":"postgres","함수권한":"{postgres=X/postgres,service_role=X/postgres}","anon_실행":false,"authenticated_실행":false,"service_role_실행":true},{"proname":"qz_profiles_guard","인자":"","반환":"trigger","security_definer":false,"설정":"{\"search_path=public, pg_temp\"}","소유자":"postgres","함수권한":"{postgres=X/postgres}","anon_실행":false,"authenticated_실행":false,"service_role_실행":false}]
```

#### 조회 7. 기본 권한(pg_default_acl, postgres의 public) (호출 2026-12-06 16:19:17 +0900)

```sql
select defaclrole::regrole as 소유역할, defaclnamespace::regnamespace as 스키마, defaclobjtype as 종류, defaclacl::text as 권한 from pg_default_acl where defaclrole = 'postgres'::regrole and defaclnamespace = 'public'::regnamespace order by defaclobjtype;
```

```json
[{"소유역할":"postgres","스키마":"public","종류":"S","권한":"{postgres=rwU/postgres}"},{"소유역할":"postgres","스키마":"public","종류":"f","권한":"{postgres=X/postgres}"},{"소유역할":"postgres","스키마":"public","종류":"r","권한":"{postgres=arwdDxtm/postgres}"}]
```

#### 조회 8. 함수 본문 해시와 한글 확인 (호출 2026-12-06 16:19:27 +0900)

```sql
select p.proname, md5(p.prosrc) as 본문_md5, length(p.prosrc) as 본문_길이, (p.prosrc ~ '막힘') as 한글_막힘_포함, obj_description('public.qz_profiles'::regclass, 'pg_class') as 테이블_설명, (select count(*) from public.qz_profiles) as 프로필_행수 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'qz\_%' order by p.proname;
```

```json
[{"proname":"qz_create_profile","본문_md5":"62edcd562b9dcd6e383ccce2f823126c","본문_길이":929,"한글_막힘_포함":true,"테이블_설명":"사용자별 표시 이름과 역할(공고 2.7.3항의 필수 테이블)","프로필_행수":0},{"proname":"qz_profiles_guard","본문_md5":"419b87e491c6b455c1d79d6816c71865","본문_길이":326,"한글_막힘_포함":true,"테이블_설명":"사용자별 표시 이름과 역할(공고 2.7.3항의 필수 테이블)","프로필_행수":0}]
```

**0001 파일과 비교한 결과**

| 항목 | 0001 파일 | 조회 결과 | 같음 |
|---|---|---|---|
| 컬럼 | `user_id uuid pk`, `display_name text not null`, `role text not null`, `created_at timestamptz default now()` | 같은 4개 컬럼, 모두 `NO`(not null), `created_at`의 기본값 `now()` | 같음 |
| 제약 | 기본 키, `auth.users` 참조(`on delete restrict`), 표시 이름 길이 1~20과 앞뒤 공백 없음, 역할 `setter`·`player` | `qz_profiles_pkey`, `qz_profiles_user_id_fkey`(`ON DELETE RESTRICT`), `qz_profiles_display_name_len_chk`, `qz_profiles_role_chk`가 모두 있음 | 같음 |
| RLS | 켜고 강제 | `relrowsecurity = true`, `relforcerowsecurity = true`, 정책 0개 | 같음 |
| 테이블 권한 | `service_role`에 `select`만, `anon`·`authenticated`는 없음 | `relacl = {postgres=arwdDxtm/postgres,service_role=r/postgres}`. `has_table_privilege`는 `service_role`의 `select`만 `true`이고 `anon`, `authenticated`의 7개 권한과 `service_role`의 나머지 6개가 모두 `false` | 같음 |
| 트리거 | `qz_profiles_guard`, 수정·삭제 전, 행마다 | `BEFORE DELETE OR UPDATE ... FOR EACH ROW`, 켜짐(`tgenabled = O`) | 같음 |
| 함수 | `qz_create_profile`은 `security definer`, `search_path = public, pg_temp`, `service_role`에만 실행 권한. `qz_profiles_guard`는 아무에게도 실행 권한을 주지 않음 | `qz_create_profile`: `security_definer = true`, 설정 `search_path=public, pg_temp`, `proacl = {postgres=X/postgres,service_role=X/postgres}`, 실행 가능 여부는 `anon` 거짓, `authenticated` 거짓, `service_role` 참. `qz_profiles_guard`: `proacl = {postgres=X/postgres}`, 세 역할 모두 거짓 | 같음 |
| 기본 권한 회수 | `postgres`가 `public`에 만드는 테이블·시퀀스·함수의 기본 권한에서 `anon`, `authenticated`, `service_role` 제거 | `postgres`의 `public` 기본 권한이 테이블 `{postgres=arwdDxtm/postgres}`, 시퀀스 `{postgres=rwU/postgres}`, 함수 `{postgres=X/postgres}`. 이 항목 앞 절 「조회한 쿼리와 결과 원문」의 조회(`anon=Dxtm` 등)와 달리 `anon`, `authenticated`, `service_role` 항목이 사라짐 | 같음 |
| 함수 본문(한글 포함) | 0001 파일의 `$$ ... $$` 본문 | DB의 `md5(prosrc)`가 파일 본문을 **CRLF 줄바꿈으로 바꾼 것**의 md5와 같음(`qz_create_profile` `62edcd562b9dcd6e383ccce2f823126c`, 929자, `qz_profiles_guard` `419b87e491c6b455c1d79d6816c71865`, 326자). LF 그대로의 파일 본문과는 다름(`30a80ee9…`, 899자 / `f87550a1…`, 313자). 차이는 줄바꿈뿐이다. SQL Editor에 붙여 넣으면 브라우저가 줄바꿈을 CRLF로 바꾸는 것으로 보이며 한글은 그대로다 | 글자는 같음, 줄바꿈만 다름 |
| 테이블 설명 | `사용자별 표시 이름과 역할(공고 2.7.3항의 필수 테이블)` | 같은 문장이 한글 그대로 저장됨 | 같음 |
| 프로필 행 | 아직 넣지 않음 | 0행 | 같음 |

- 위 비교에서 이 항목의 앞 절 「직접 확인한 것과 없는 것」 표의 「실제 테이블에서 `Dxtm`이 붙는지」 칸을 채웠다. 조회로 확인된 것은 **고친 뒤의 상태**(0001이 회수한 결과)뿐이다. 고치기 전에 실제 테이블에 `Dxtm`이 붙었는지는 이 DB에서 재현할 수 없고(0001이 기본 권한을 먼저 회수하므로), 기본 권한의 정의에서 나온 추론으로 남는다.
- 확인하지 않은 것: `qz_create_profile`을 실제로 호출해 프로필이 만들어지고 두 번째 호출이 거부되는지, `anon`·`authenticated`로 REST를 호출해 거부되는지는 이 조회로 확인하지 않았다(읽기 전용 조회이고 호출하지 않았다. 이 시점에는 프로필 행이 0개였다). 7.1절의 확인 항목으로 따로 한다. 이 함수는 이후 사용자가 채점용 프로필을 넣으면서 처음 호출되었고, 그 결과는 아래 「채점용 프로필 5행 확인」에 있다.

### 채점용 프로필 5행 확인(읽기 전용)

- 사용자가 2026-12-06에 SQL Editor에서 일회성 SQL을 실행해 Success를 확인하고 16:39:11 +0900에 알렸다. 그 SQL은 저장소에 남기지 않는다(PLAN 11장 7번). 이름 끝부분(`setter1` 등)으로 계정을 찾아 `qz_create_profile`을 5번 부른다. 이것이 **이 함수의 첫 실제 호출**이다.
- 조회는 이 세션(제목 「PLAN 7.1절 진행」)의 2026-12-06 16:39:20 +0900 호출이다. 읽기 전용이고, `user_id`와 이메일은 조회하지 않았다. 계정과 표시 이름이 짝인지는 SQL 안에서 참·거짓으로만 비교했다.

쿼리 원문:

```sql
select p.display_name as 표시이름, p.role as 역할, (lower(substring(split_part(u.email, '@', 1) from '(?i)(?:setter|player)[0-9]+$')) = case p.display_name when '출제자1' then 'setter1' when '출제자2' then 'setter2' when '응시자1' then 'player1' when '응시자2' then 'player2' when '응시자3' then 'player3' end) as 계정_짝이_맞음, (p.created_at is not null) as 생성시각_있음, (select count(*) from public.qz_profiles) as 전체_행수, (select count(*) from auth.users) as 계정_수 from public.qz_profiles p join auth.users u on u.id = p.user_id order by p.display_name;
```

결과 원문(`<untrusted-data-…>` 경계 안쪽 JSON, 세션 기록에서 옮김):

```json
[{"표시이름":"응시자1","역할":"player","계정_짝이_맞음":true,"생성시각_있음":true,"전체_행수":5,"계정_수":5},{"표시이름":"응시자2","역할":"player","계정_짝이_맞음":true,"생성시각_있음":true,"전체_행수":5,"계정_수":5},{"표시이름":"응시자3","역할":"player","계정_짝이_맞음":true,"생성시각_있음":true,"전체_행수":5,"계정_수":5},{"표시이름":"출제자1","역할":"setter","계정_짝이_맞음":true,"생성시각_있음":true,"전체_행수":5,"계정_수":5},{"표시이름":"출제자2","역할":"setter","계정_짝이_맞음":true,"생성시각_있음":true,"전체_행수":5,"계정_수":5}]
```

- 확인한 것: `qz_profiles`가 5행이고 `auth.users`도 5계정이다. 표시 이름과 역할이 `출제자1`·`출제자2`는 `setter`, `응시자1`~`응시자3`은 `player`다. 5행 모두 `계정_짝이_맞음`이 참이어서 이름 끝부분 `setter1`↔`출제자1`, `setter2`↔`출제자2`, `player1`~`player3`↔`응시자1`~`응시자3`이 맞게 들어갔다. 생성 시각도 5행 모두 있다. 표시 이름은 가상 이름이다(실제 사람의 이름이 아님).
- 이 조회로 알 수 있는 것은 `qz_create_profile`의 **성공 경로**가 한 번 동작했다는 것뿐이다(역할·이름 길이 검사와 외래 키를 통과해 행이 만들어짐).
- **읽기만으로 확인할 수 없는 것**: 이미 프로필이 있는 사용자에게 `qz_create_profile`을 한 번 더 부르면 「이미 프로필이 있어 역할을 다시 고를 수 없습니다」로 거부되는지. 행이 이미 있다는 사실은 거부의 전제일 뿐 거부가 실제로 일어난다는 증거가 아니고, 그 동작을 보려면 함수를 호출해야 하는데 호출은 쓰기 시도라서 읽기 전용 연결로는 할 수 없다. 같은 이유로 `qz_profiles_guard` 트리거(역할·사용자 번호 변경 거부, 삭제 거부), 표시 이름 길이와 잘못된 역할의 거부도 이 조회로는 확인하지 못했다. 이들은 PLAN 7.1절의 확인 항목(역할을 고른 뒤 바꿀 수 없음, DB에서 `role` 변경 거부를 SQL로 확인)에서 실제로 호출·변경을 시도해 확인한다. 그때까지 「역할 불변」은 설계와 코드로만 있고 실행 결과로는 확인되지 않은 상태다.
- 채점용 계정 5개는 이미 프로필이 있으므로, 「새 사용자의 첫 로그인에서 역할 선택 화면이 나오는지」는 이 계정으로 시험할 수 없다(새 깃허브 계정으로 시험하는 7.1절 항목).

### 남은 일

- (완료) 마이그레이션 0001 적용과, 그 뒤 조회로 위 표의 「실제 테이블」 칸을 채우는 일.
- 세션 제목: 사용자가 2026-12-06에 제목 「PLAN 7.1절 진행」을 바꾸지 않기로 했다(이미 캡처한 화면과 기록이 지금 제목을 가리킨다). 이 세션의 이름은 그대로 두고, 새 세션부터 PLAN 2.4절 규칙(`퀴즈-<단계번호>-<일>`)을 따른다.
- `report/evidence/INDEX.md`에는 아직 쓰지 않았다. 보고서 사례로 쓸지 판단한 뒤(위 「한계」) 쓴다.

## 2026-12-06 SQL 복사 명령이 한글을 깨뜨림(`Get-Content`에 `-Encoding UTF8` 없음)

클로드가 안내한 PowerShell 복사 명령 때문에 SQL Editor에 붙여 넣은 SQL의 한글이 깨졌다. 실행하기 전에 사용자가 발견해서 DB에는 영향이 없었다(조회로 확인, 위 「0001 적용 뒤 읽기 전용 확인」). 코드가 아니라 **대화 속 안내**의 오류다.

### 고치기 전 상태

- 클로드가 이 세션에서 안내한 명령(대화 기록의 2026-12-06T07:07:45Z, 16:07:45 +0900의 응답):

  ```powershell
  Get-Content db\migrations\0001_profiles.sql -Raw | Set-Clipboard
  ```

- 사용자 보고(2026-12-06): 이 명령으로 복사해 SQL Editor에 붙여 넣으니 한글이 깨졌다. 깨진 SQL을 붙여 넣은 화면(실행하지 않음)과, 고친 명령으로 다시 복사해 실행한 Success 화면을 사용자가 캡처해 두었다. 캡처 파일은 아직 `report/evidence/`에 넣지 않았다.

### 원인(클로드가 직접 재현)

- 저장소의 SQL 파일은 BOM이 없는 UTF-8이다(앞 3바이트 `2D 2D 20`, 즉 `-- `).
- 이 PC의 도구 창은 Windows PowerShell 5.1이고 시스템 ANSI 코드페이지가 949다. 5.1의 `Get-Content`는 `-Encoding`이 없으면 BOM 없는 파일을 시스템 ANSI로 읽는다. UTF-8 한글 바이트를 949로 해석하므로 글자가 깨진다.
- 재현은 클립보드를 건드리지 않고 메모리에서 했다. 같은 파일을 .NET `ReadAllText(..., UTF8)`로 읽은 정상 본문과 비교했다. 실행 시각 2026-12-06 16:19:45 +0900(이 세션, PowerShell 도구 호출 시각).

재현 명령과 출력 원문(일부 줄만 출력하게 했고 나머지는 고치지 않았다):

```powershell
$f = "db\migrations\0001_profiles.sql"
"PowerShell 버전: $($PSVersionTable.PSVersion)"
"기본 ANSI 코드페이지: $([Console]::OutputEncoding.CodePage) / 시스템 ANSI: $([System.Text.Encoding]::Default.CodePage)"
$bytes = [IO.File]::ReadAllBytes((Resolve-Path $f))
"파일 앞 3바이트(BOM 여부): " + (($bytes[0..2] | ForEach-Object { '{0:X2}' -f $_ }) -join ' ')
$정상 = [IO.File]::ReadAllText((Resolve-Path $f), [Text.Encoding]::UTF8)
$옛명령 = Get-Content $f -Raw
$새명령 = Get-Content $f -Raw -Encoding UTF8
"옛 명령(-Encoding 없음) = 정상 본문?  " + ($옛명령 -ceq $정상)
"새 명령(-Encoding UTF8) = 정상 본문?  " + ($새명령 -ceq $정상)
$줄 = ($옛명령 -split "`n" | Where-Object { $_ -match 'comment on table' }) 
"옛 명령 결과의 한 줄: " + ($옛명령 -split "`n" | Select-String 'comment on table' | Select-Object -First 1).Line
"새 명령 결과의 한 줄: " + ($새명령 -split "`n" | Select-String 'comment on table' | Select-Object -First 1).Line
```

출력:

```text
PowerShell 버전: 5.1.26100.9711
기본 ANSI 코드페이지: 65001 / 시스템 ANSI: 949
파일 앞 3바이트(BOM 여부): 2D 2D 20
옛 명령(-Encoding 없음) = 정상 본문?  False
새 명령(-Encoding UTF8) = 정상 본문?  True
옛 명령 결과의 한 줄: comment on table public.qz_profiles is '?ъ슜?먮퀎 ?쒖떆 ?대쫫怨???븷(怨듦퀬 2.7.3??쓽 ?꾩닔 ?뚯씠釉?';
새 명령 결과의 한 줄: comment on table public.qz_profiles is '사용자별 표시 이름과 역할(공고 2.7.3항의 필수 테이블)';
```

해석: 「옛 명령」은 한글이 깨진 글자(`?ъ슜?먮퀎 ...`)를 만들고 정상 본문과 같지 않다(`False`). `-Encoding UTF8`을 붙인 명령은 정상 본문과 같다(`True`). 한글이 깨진다는 사용자 보고와 같은 현상을 재현한 것이다. 사용자의 캡처를 클로드는 보지 못했으므로, 캡처 속 글자가 이 출력과 글자까지 같은지는 확인하지 않았다.

### 클로드가 틀렸다는 증거

- 그 응답이 나온 턴은 사용자의 입력 「SQL Editor에 직접」(2026-12-06T07:03:20Z, 16:03:20 +0900)부터 응답(07:07:45Z, 16:07:45 +0900)까지다. 대화 기록(`eadb50c6-6f58-462c-9a66-b0aebb93ad35.jsonl`)에서 이 턴의 도구 호출 49개를 확인했다. 복사 명령(`Get-Content`, `Set-Clipboard`)을 실행하거나 인코딩을 확인한 호출은 **없다**(「Encoding」이라는 글자에 걸린 4건은 모두 `PYTHONIOENCODING` 환경 변수다). 즉 명령을 실행해 보지 않고 안내했고, 그 응답은 이 명령을 확인하지 못했다는 말을 하지 않았다(응답이 확인하지 못했다고 밝힌 것은 SQL 자체가 DB에서 실행되는지였고, 복사 명령은 아니었다).
- 틀리게 만든 판이 든 커밋은 없다(안내는 대화에만 있었고 저장소 문서에는 없었다).
- 사용자 캡처: 깨진 SQL 화면과 Success 화면(사용자 보관).

### 규칙을 알린 곳

- 프로젝트 `CLAUDE.md`의 「지켜야 할 것」 마지막 불릿(「동작은 실제로 실행해서 확인하고, 확인하지 못한 부분은 그렇다고 말한다」). 이 문구가 들어온 커밋은 `8ef717a`(2026-12-05 19:41:15 +0900)다. 알린 시각이 틀린 시각보다 앞선다.
- 공고에서 온 규칙이 아니다. 이 사례를 보고서 3.3절 5번에 쓸지는 공고 규칙과의 연결이 없다는 점을 보고 판단해야 한다.

### 고친 곳

- 문서: `docs/PLAN.md` 7.1절에 「SQL 복사 명령」 구현 메모를 더했다. 명령에 `-Encoding UTF8`을 넣고 원인을 적었다. 커밋 `6e7e391`(2026-12-06 16:20:09 +0900).

  ```powershell
  Get-Content db\migrations\0001_profiles.sql -Raw -Encoding UTF8 | Set-Clipboard
  ```

- 이후 안내: Windows PowerShell 5.1에서 파일을 `Get-Content`로 읽거나 복사하는 명령에는 `-Encoding UTF8`을 붙인다. 안내하기 전에 실제로 실행해 확인하고, 확인하지 못했으면 그렇게 말한다.
- 고치기 전 푸시와 배포 캡처(PLAN 6절 3번)는 해당이 없다. 틀린 곳이 배포된 앱이 아니라 대화 속 안내이고 저장소에 없었기 때문이다.
- `CLAUDE.md`에는 이 규칙을 따로 더하지 않았다. 프로젝트 규칙으로 올릴지는 사용자가 정한다.

## 2026-12-06 `qz_`로 거른 조회가 `rls_auto_enable`을 놓침(`get_advisors`로 뒤늦게 발견)

클로드가 0001 적용 뒤의 함수 실행 권한을 조회하면서 `qz_`로 이름을 걸렀다. 그래서 `public` 스키마에 있는 Supabase 제공 함수 `rls_auto_enable()`이 `anon`과 `authenticated`에서 실행 가능하다는 점을 약 25분(16:19 → 16:44) 동안 보지 못했다. 코드의 오류가 아니라 **확인 범위를 줄인 조회**의 오류다. 이 함수를 직접 불러 보면 오류만 왔고 데이터는 오지 않았다(아래 「확인한 것」).

### 놓친 조회

- 세션: 제목 「PLAN 7.1절 진행」, `local_a7a7c968-837b-47ee-961f-49088a3613ef`. 도구 호출 시각은 대화 기록(`eadb50c6-6f58-462c-9a66-b0aebb93ad35.jsonl`)의 타임스탬프다.
- 호출 2026-12-06 16:19:16 +0900, 이 문서 위쪽 「조회 6. 함수와 실행 권한」과 같은 쿼리. 마지막 조건이 `p.proname like 'qz\_%'`다.

  ```sql
  select p.proname, pg_get_function_identity_arguments(p.oid) as 인자, pg_get_function_result(p.oid) as 반환, p.prosecdef as security_definer, p.proconfig::text as 설정, p.proowner::regrole as 소유자, p.proacl::text as 함수권한, has_function_privilege('anon', p.oid, 'execute') as anon_실행, has_function_privilege('authenticated', p.oid, 'execute') as authenticated_실행, has_function_privilege('service_role', p.oid, 'execute') as service_role_실행 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'qz\_%' order by p.proname;
  ```

  결과 원문은 함수 2개(`qz_create_profile`, `qz_profiles_guard`)뿐이었다(위쪽 조회 6의 JSON). 같은 `qz\_%` 조건이 호출 2026-12-06 16:19:27 +0900의 조회(함수 본문 `md5`와 한글 포함 여부)에도 있었다.
- 같은 날 15:45:36 +0900의 `list_tables`(`public`)는 테이블만 보여 주는 도구라 함수는 애초에 나오지 않았다.
- 이 조회들의 쿼리는 사용자가 요청한 비교 대상(「`qz_create_profile` 함수와 실행 권한」)에 맞춘 것이다. 그런데 그 요청을 「0001 파일과 비교」로 좁혀 읽었고, 파일에 없는 객체가 `public`에 더 있는지는 보지 않았다. 결과를 보고하면서도 「`qz_` 함수만 조회했다」는 한계를 말하지 않았다. 이 문서 위쪽 표의 「함수」 칸이 `같음`인 것은 **0001 파일에 있는 함수만 비교했다는 뜻**이다.
- 이 세션에서 `quiz-db-reviewer`를 돌리지 않았다(대화 기록에 서브에이전트 호출이 없다). `docs/TEST-PLAN.md`의 H-21 문구도 「모든 `qz_` 테이블…함수 실행 권한」으로 `qz_`에 한정돼 있었다(고친 곳 참조).

### 발견한 과정

- 2026-12-06 16:44:11 +0900, 단계 1의 DB 시험(TEST-PLAN H-21)을 하면서 `get_advisors`(`type=security`)를 불렀다. 경고(WARN) 2건이 나왔다(원문은 `report/evidence/stage1-db/mcp-readonly-2026-12-06T07-44Z.txt`).
  - `anon_security_definer_function_executable`: `public.rls_auto_enable()`을 `anon`이 `/rest/v1/rpc/rls_auto_enable`로 실행할 수 있음
  - `authenticated_security_definer_function_executable`: 같은 함수를 로그인한 사용자가 실행할 수 있음
- 16:44:26 +0900 `qz_` 필터 없이 `public`의 모든 함수를 조회: `rls_auto_enable`은 `security_definer = true`, 소유자 `postgres`, `proacl = null`(권한 목록이 비어 있어 기본값 `PUBLIC` 실행), `anon_실행`·`authenticated_실행` 모두 `true`.
- 같은 시각 `pg_event_trigger` 조회: 이벤트 트리거 `ensure_rls`(`ddl_command_end`, 태그 `CREATE TABLE`, `CREATE TABLE AS`, `SELECT INTO`)가 이 함수를 부른다. 16:45:22 +0900 `pg_get_functiondef`로 본문을 읽었다(새 `public` 테이블에 `enable row level security`를 실행하고 실패는 `RAISE LOG`만 한다). 모두 위 증거 파일에 원문이 있다.
- 같은 날 16:45 +0900대에 돌린 시험(`tests/db/profiles.test.ts`, 커밋 `a793aa6`의 「H-02 보완」, 증거 `report/evidence/stage1-db/run-고치기전-a793aa6-2026-12-06T07-45-52-168Z.txt`)에서 publishable 키로 `POST /rest/v1/rpc/rls_auto_enable`을 부르면 응답이 `{"상태":400,"본문":{"code":"0A000","details":null,"hint":null,"message":"cannot display a value of type event_trigger"}}`였다. 데이터는 오지 않았다. 오류가 나는 이유는 확인하지 않았다.

### 확인한 것과 확인하지 못한 것

- 확인한 것: 위 조회와 시험의 원문. 그리고 `public` 스키마에 테이블을 만들 수 있는 역할은 `postgres`뿐이다(그래서 확인용 SQL은 `postgres`로만 시험한다). 호출 2026-12-06 16:5x +0900(0002 작성 중), 읽기 전용 `execute_sql`, 결과 원문(`rls_auto_enable_실행`은 0002 적용 전이라 모두 참):

  ```sql
  select r.rolname as 역할, has_schema_privilege(r.rolname, 'public', 'create') as public_스키마_create, has_schema_privilege(r.rolname, 'public', 'usage') as public_스키마_usage, has_function_privilege(r.rolname, 'public.rls_auto_enable()', 'execute') as rls_auto_enable_실행 from (values ('postgres'), ('anon'), ('authenticated'), ('service_role')) as r(rolname) order by 1;
  ```

  ```json
  [{"역할":"anon","public_스키마_create":false,"public_스키마_usage":true,"rls_auto_enable_실행":true},{"역할":"authenticated","public_스키마_create":false,"public_스키마_usage":true,"rls_auto_enable_실행":true},{"역할":"postgres","public_스키마_create":true,"public_스키마_usage":true,"rls_auto_enable_실행":true},{"역할":"service_role","public_스키마_create":false,"public_스키마_usage":true,"rls_auto_enable_실행":true}]
  ```
- **확인하지 못한 것**
  - 0002를 적용한 결과. 아직 적용하지 않았다. 사용자가 SQL Editor에서 실행해야 하고, 적용 뒤 `db/checks/0002_rls_auto_enable_check.sql`을 실행해 새 테이블에 RLS가 켜지는지 확인한다.
  - `db/checks/0002_rls_auto_enable_check.sql`과 `db/migrations/0002_rls_auto_enable_revoke.sql`의 **문법**. 클로드의 연결은 읽기 전용이라 실행할 수 없고, 읽기 전용 연결로 구문 검사를 하려던 호출은 권한 분류기가 막았다(운영 DB에 쓰는 문장이 들어 있어서). 우회하지 않았다. 로컬에는 Postgres가 없다.
  - `db/checks/0001_profiles_guard_check.sql`은 읽기 전용 연결로 한 번 보냈고 `cannot execute UPDATE in a read-only transaction`(첫 `update`, 파일의 13번째 줄 근처)에서 멈췄다. 그 앞까지 문법 오류는 없었다는 뜻이지, 트리거 거부를 확인한 것은 아니다. 읽기 전용이라 데이터는 바뀌지 않았다.
  - 이 함수가 왜 직접 호출에서 오류가 나는지, 열어 둔 상태에서 악용 가능한 경로가 없는지는 확인하지 않았다. 닫는 쪽으로 정했다.

### 규칙을 알린 곳

- 프로젝트 `CLAUDE.md`의 「지켜야 할 것」 마지막 불릿(「확인하지 않은 것을 확인했다고 보고하지 않는다」「확인하지 못한 부분은 그렇다고 말한다」). 이 문구는 커밋 `8ef717a`(2026-12-05 19:41:15 +0900)에서 들어왔다.
- 공고의 규칙에서 온 것은 아니다. 보고서 3.3절 5번에 쓸지는 이 점을 보고 판단한다.

### 고친 곳

- 문서(먼저): 커밋 `5a20907`(2026-12-06 16:52:37 +0900) — `docs/DESIGN.md` 4.1절에 「`qz_`가 아닌 `public` 함수도 닫는다」와 「확인 쿼리를 `qz_`로 거르지 않는다」, `docs/TEST-PLAN.md` H-21을 `public` 전체 함수와 `get_advisors` 전체로 고침, `docs/PLAN.md` 7.1절에 결정과 마이그레이션 0002를 적음.
- 마이그레이션: 커밋 `ebd5ab4`(2026-12-06 16:54:34 +0900) — `db/migrations/0002_rls_auto_enable_revoke.sql`(`revoke execute on function public.rls_auto_enable() from public, anon, authenticated;`, 함수가 있을 때만), `db/checks/0002_rls_auto_enable_check.sql`(새 테이블에 RLS가 켜지는지, 전부 롤백), `db/checks/0001_profiles_guard_check.sql`(트리거 거부, 전부 롤백).
- 이후: 함수 실행 권한은 `qz_`로 거르지 않고 `public` 전체와 `get_advisors`로 확인한다. 걸렀다면 걸렀다고 보고에 적는다.
- 고치기 전 푸시와 배포 캡처(PLAN 6절 3번)는 해당이 없다. 틀린 곳이 앱 코드가 아니라 조회 범위이고, 고치기 전 상태는 이 문서와 증거 파일에 원문으로 남아 있다.
- 0002의 적용 결과와 적용 뒤 확인 결과는 이 문서 맨 끝의 「0002 적용과 확인 SQL 실행 결과」에 더했다.

## 2026-12-06 실행하지 못해 문법을 확인하지 못한 확인용 SQL이 틀렸음(`operator is not unique: text || "char"`)

클로드가 만든 `db/checks/0002_rls_auto_enable_check.sql`을 사용자가 SQL Editor에서 실행하자 오류가 났다. 이 파일은 커밋 당시 「문법을 확인하지 못했다」고 이미 밝혔고(이 문서 위쪽 「`qz_`로 거른 조회가 `rls_auto_enable`을 놓침」의 「확인하지 못한 것」), 실제로 틀린 곳이 있었다. 임시 테이블을 만들기 전에 난 오류라 DB는 바뀌지 않았다(사용자 보고).

### 고치기 전 상태

- 틀린 파일: `db/checks/0002_rls_auto_enable_check.sql`(커밋 `ebd5ab4`, 2026-12-06 16:54:34 +0900). 틀린 줄:

  ```sql
  select string_agg(evtname || '=' || evtenabled, ', ') into v_이벤트트리거
    from pg_event_trigger where evtfoid = 'public.rls_auto_enable()'::regprocedure;
  ```

- 사용자가 알려 준 오류(사용자가 입력한 그대로이며, 클로드는 오류 화면을 보지 못했다. `...`는 사용자가 줄인 부분이다):
  - `ERROR 42725: operator is not unique: text || "char"`
  - `QUERY: select string_agg(evtname || '=' || evtenabled, ', ') from pg_event_trigger ...`
- 오류 화면의 시각: **사용자가 알려 주지 않았고 클로드는 화면을 보지 못했다.** 이 오류를 알리는 사용자의 메시지가 대화에 들어온 시각이 2026-12-06 17:02:28 +0900(대화 기록의 타임스탬프)이다. 화면에 찍힌 시각이 필요하면 사용자의 캡처로 채운다.

### 원인(클로드가 재현)

- `pg_event_trigger.evtname`은 `name`, `evtenabled`는 `"char"` 형이다. `name || '='`는 `text`가 되고, `text || "char"`는 후보 연산자를 하나로 고를 수 없어서 `42725`가 난다(HINT 원문: `Could not choose a best candidate operator`). 같은 식의 `text || boolean`, `text || bigint`는 아래 모의 실행에서 문제가 없었다. 후보 연산자가 정확히 무엇인지는 확인하지 않았다.
- 재현: 호출 2026-12-06 17:03:12 +0900, 읽기 전용 `execute_sql`(`select`만이라 데이터를 바꾸지 않는다). 쿼리와 오류 원문:

  ```sql
  select (select string_agg(evtname || '=' || evtenabled, ', ') from pg_event_trigger where evtfoid = 'public.rls_auto_enable()'::regprocedure) as 원래_식_오류가_나야_함;
  ```

  ```text
  ERROR:  42725: operator is not unique: text || "char"
  LINE 1: select (select string_agg(evtname || '=' || evtenabled, ', ') from pg_event_trigger where evtfoid = 'public.rls_auto_enable()'::regprocedure) as 원래_식_오류가_나야_함;
                                                   ^
  HINT:  Could not choose a best candidate operator. You might need to add explicit type casts.
  ```

  사용자가 본 오류와 같은 번호(`42725`)와 같은 문구다.

### 클로드가 틀렸다는 증거

- 이 쿼리는 `select`만으로 미리 시험할 수 있었다. 커밋 전에 읽기 전용 연결로 쓰는 문장을 뺀 모의 실행을 하지 않았다. 대신 쓰는 문장이 든 전체 SQL을 읽기 전용 연결로 보내려다 권한 분류기에 막혔고(16:54), 우회하지 않고 「문법을 확인하지 못했다」고 보고하는 데서 멈췄다. 막힌 뒤에 `select`만 쓰는 모의 실행으로 바꿔 시험해 보지 않은 것은 클로드의 빈틈이다.
- 같은 호출들의 시각은 대화 기록의 타임스탬프다: 2026-12-06 16:54:06(`0002` 확인 SQL 전체, 거부됨), 16:54:10(가드 확인 SQL, 읽기 전용 오류로 멈춤).

### 고친 곳

- 문서(먼저): 커밋 `f14f2a8`(2026-12-06 17:03:27 +0900) — `docs/PLAN.md` 7.1절에 오류와 규칙(`||`에 `name`, `"char"`, `oid`, 배열을 그대로 넣지 않고 `::text`를 붙인다. 문법을 실행으로 확인하지 못한 SQL은 그렇다고 적고, 가능하면 읽기 전용 모의 실행으로 형 변환부터 확인한다)을 적었다.
- SQL: 커밋 `e8de909`(2026-12-06 17:03:37 +0900) — `db/checks/0002_rls_auto_enable_check.sql`의 해당 줄을 `string_agg(evtname::text || '=' || evtenabled::text, ', ')`로 바꾸고 이유를 주석으로 달았다.
- 같은 종류의 모호한 곳이 더 없는지 두 확인 SQL의 모든 `||`, 형 변환, 함수 호출을 살폈다. `text || boolean`, `text || bigint`, `text || text`는 `||`가 처리하므로 그대로 두었다. `has_function_privilege('anon', 'public.rls_auto_enable()', 'execute')`와 `'...'::regprocedure`, `to_regclass`, `gen_random_uuid()`도 고칠 곳이 아니다. 이 판단을 말만이 아니라 실행으로 확인했다(아래).

### 고친 뒤의 읽기 전용 모의 실행(원문)

실제 쓰는 문장(`create table`, `update`, `delete`)은 읽기 전용 연결에서 실행할 수 없으므로 그 줄을 빼거나 같은 모양의 모의 문장으로 바꿔 보냈다. 형 변환과 문자열 조립, `get diagnostics` 같은 나머지는 실제 파일과 같다. **쓰는 문장 자체의 동작은 이 모의 실행으로 확인한 것이 아니다.**

- 호출 2026-12-06 17:03:08 +0900, 0002 확인 SQL에서 `create table` 두 문장을 빼고 `v_rls1 := true; v_rls2 := null;`로 모의(고친 `::text` 줄 포함). 결과 원문:

  ```text
  ERROR:  P0001: qz:확인:모두 롤백됨(데이터는 바뀌지 않았다).
  실행 가능 anon=false, authenticated=false, service_role=false, postgres=true
  함수 권한 목록={postgres=X/postgres}
  이 함수를 부르는 이벤트 트리거=ensure_rls=O (O는 켜짐)
  새 테이블(CREATE TABLE)의 RLS=true
  새 테이블(CREATE TABLE AS)의 RLS=(테이블 없음)
  기대: anon, authenticated, service_role은 false, postgres는 true, 두 새 테이블의 RLS는 true
  CONTEXT:  PL/pgSQL function inline_code_block line 34 at RAISE
  ```

  (마지막 두 줄의 RLS 값은 모의 값이다. 앞의 네 줄은 실제 조회 결과다.)
- 호출 17:03:11 +0900, 가드 확인 SQL에서 `update`·`delete` 자리를 `perform`과 `raise exception`으로 모의. 결과 원문:

  ```text
  ERROR:  P0001: qz:확인:모두 롤백됨(데이터는 바뀌지 않았다).
  대조군(표시 이름을 같은 값으로 갱신): 갱신된 행 1개, 오류 없음(기대: 1개)
  역할 변경: 거부됨 → qz:막힘:역할은 바꿀 수 없습니다
  삭제: 거부되지 않음(지워진 행 1개) ← 문제
  기대: 대조군은 1개, 세 시도 모두 「거부됨」이고 문구는 각각 「qz:막힘:역할은 바꿀 수 없습니다」, 「qz:막힘:사용자 번호는 바꿀 수 없습니다」, 「qz:막힘:프로필은 지울 수 없습니다」
  CONTEXT:  PL/pgSQL function inline_code_block line 30 at RAISE
  ```

  「삭제: 거부되지 않음 … ← 문제」 줄은 모의 문장(`perform 1`)이 일부러 거부하지 않게 쓰여서 나온 것이며 실제 트리거의 결과가 아니다. 이 모의 실행이 보여 주는 것은 문자열 조립과 `get stacked diagnostics`, `get diagnostics`의 형 처리에 오류가 없다는 점이다.
- 호출 17:03:13 +0900, 읽기 전용: 0002가 이미 적용된 상태다. `anon`, `authenticated`의 `rls_auto_enable()` 실행이 모두 `false`, `proacl = {postgres=X/postgres}`.

### 확인하지 못한 것

- 고친 0002 확인 SQL을 SQL Editor에서 끝까지 실행한 결과(새 테이블 두 개에 RLS가 켜지는지). 사용자가 다시 실행해야 한다.
- 가드 확인 SQL의 실제 `update`·`delete` 결과(트리거 거부). 아직 사용자가 실행하지 않았다.
- 0002를 사용자가 언제 어떻게 적용했는지. 적용된 상태인 것만 읽기 전용 조회로 확인했다.

### 규칙을 알린 곳

- 프로젝트 `CLAUDE.md`의 「지켜야 할 것」 마지막 불릿(「확인하지 못한 부분은 그렇다고 말한다」). 이번에는 확인하지 못했다고 밝힌 것은 지켰으나, 시험할 수 있는 부분(`select`만 쓰는 식)을 시험하지 않았다.
- 공고의 규칙에서 온 것은 아니다. 보고서 3.3절 5번에 쓸지는 이 점을 보고 판단한다.

## 2026-12-06 0002 적용과 확인 SQL 실행 결과(사용자가 실행, 클로드는 읽기 전용으로 사후 확인)

위 두 사례(「`qz_`로 거른 조회가 `rls_auto_enable`을 놓침」, 「…연산자 모호 오류」)의 뒤를 잇는 기록이다. **이 절의 확인 SQL 결과는 사용자가 SQL Editor에서 직접 실행한 것이다. 클로드가 실행한 것이 아니고, 클로드는 사용자의 캡처 화면을 보지 못했다.** 아래 「사용자가 알려 준 결과」는 사용자가 대화에 입력한 문장 그대로다(2026-12-06 17:07:37 +0900, 대화 기록의 메시지 시각). 캡처 파일은 아직 `report/evidence/`에 넣지 않았다(사용자 보관).

### 적용

- 마이그레이션 0002(`db/migrations/0002_rls_auto_enable_revoke.sql`, 커밋 `ebd5ab4`)는 사용자가 SQL Editor에서 적용한 것으로 보인다. **사용자가 적용했다고 직접 말한 시각은 없다.** 클로드가 읽기 전용으로 처음 확인한 시각은 2026-12-06 17:03:13 +0900이고 그때 이미 `anon`, `authenticated`의 실행 권한이 `false`, 함수 권한이 `{postgres=X/postgres}`였다(위 사례의 「고친 뒤의 읽기 전용 모의 실행」 마지막 항목).

### 사용자가 알려 준 결과(사용자 입력 원문, 클로드가 실행한 것이 아님)

> 0002 확인과 가드 확인을 SQL Editor에서 실행했어. 둘 다 qz:확인:으로 시작하는 문구가 나왔어.
> 0002 확인: 실행 권한 anon=false, authenticated=false, service_role=false, postgres=true. 함수 권한 목록={postgres=X/postgres}. 이벤트 트리거 ensure_rls=O. CREATE TABLE과 CREATE TABLE AS 둘 다 RLS=true.
> 가드 확인: 대조군 갱신 1개 오류 없음. 역할 변경, 사용자 번호 변경, 삭제가 각각 qz:막힘:역할은 바꿀 수 없습니다, qz:막힘:사용자 번호는 바꿀 수 없습니다, qz:막힘:프로필은 지울 수 없습니다로 거부됨.

기대값(각 SQL 끝의 「기대」 줄)과 비교하면 모두 같다.

| 확인 | 기대 | 사용자가 알려 준 결과 | 같음 |
|---|---|---|---|
| `0002_rls_auto_enable_check.sql` 실행 권한 | `anon`, `authenticated`, `service_role` 거짓, `postgres` 참 | 거짓, 거짓, 거짓, 참 | 같음 |
| 같은 파일, 함수 권한 목록 | `{postgres=X/postgres}`(0002 적용 결과) | `{postgres=X/postgres}` | 같음 |
| 같은 파일, 이벤트 트리거 | `ensure_rls`가 켜져 있음(`O`) | `ensure_rls=O` | 같음 |
| 같은 파일, 새 테이블의 RLS | `CREATE TABLE`, `CREATE TABLE AS` 모두 참 | 둘 다 `RLS=true` | 같음 |
| `0001_profiles_guard_check.sql` 대조군 | 같은 값으로 갱신 1개, 오류 없음 | 1개, 오류 없음 | 같음 |
| 같은 파일, 역할 변경 | `qz:막힘:역할은 바꿀 수 없습니다`로 거부 | 같은 문구로 거부 | 같음 |
| 같은 파일, 사용자 번호 변경 | `qz:막힘:사용자 번호는 바꿀 수 없습니다`로 거부 | 같은 문구로 거부 | 같음 |
| 같은 파일, 삭제 | `qz:막힘:프로필은 지울 수 없습니다`로 거부 | 같은 문구로 거부 | 같음 |

- 두 SQL의 문구가 `qz:확인:`으로 시작했다는 것은 안에서 일부러 낸 마지막 오류가 나왔다는 뜻이다. 그래서 안에서 한 일은 모두 롤백됐다(`postgres` 역할로 실행).
- 이 결과로 PLAN 7.1절의 「`qz_profiles_guard` 트리거 거부」(이전에 확인하지 못한 항목)와 「0002 적용 뒤 RLS 자동 켜기가 계속 동작하는가」가 확인됐다. 단, 근거는 사용자가 알려 준 결과이고 화면 캡처는 클로드가 보지 못했다.

### 클로드가 읽기 전용으로 직접 한 사후 확인(원문: `report/evidence/stage1-db/mcp-readonly-0002-after-2026-12-06T08-07Z.txt`)

호출 시각은 모두 2026-12-06 17:07:44~17:08:09 +0900이고 연결은 읽기 전용이다. 이 조회들은 위 확인 SQL이 데이터를 남기지 않았는지와 0002의 효과를 별도로 본 것이다.

- 임시 테이블이 남았는지: `public`의 `qz_tmp_%` 테이블이 0개.
- `qz_profiles`가 그대로인지: 5행, `응시자1:player, 응시자2:player, 응시자3:player, 출제자1:setter, 출제자2:setter`. 가드 확인 SQL이 응시자1 행을 건드리는 시도를 했지만 바뀐 것이 없다.
- 0002의 효과: `rls_auto_enable()`의 `proacl = {postgres=X/postgres}`, `anon`·`authenticated` 실행 `false`.
- `qz_` 필터 없이 `public`의 모든 함수(`qz_create_profile`, `qz_profiles_guard`, `rls_auto_enable`)를 조회: `anon`·`authenticated`가 실행할 수 있는 함수는 없고, `service_role`만 `qz_create_profile`을 실행한다.
- `get_advisors`(보안) 다시 조회: 이전의 `anon_security_definer_function_executable`과 `authenticated_security_definer_function_executable` 경고가 사라졌다. 남은 항목은 `qz_profiles`의 `rls_enabled_no_policy`(INFO, 설계대로)와 Auth의 `auth_leaked_password_protection`(WARN, 설정 항목이며 요금제에서 쓸 수 있는지는 확인하지 않았다).

### 확인하지 못한 것

- 사용자의 캡처 화면(클로드는 보지 못했다)과 클로드가 읽은 결과가 글자까지 같은지는 확인하지 않았다. 확인 SQL의 결과는 사용자가 입력한 문장을 그대로 믿은 것이다. 임시 테이블이 남지 않은 것과 프로필 5행이 그대로인 것은 클로드가 따로 읽어서 확인했다.
- 0002를 적용하지 않은 상태에서 새 테이블의 RLS가 켜졌는지(적용 전후 비교)는 하지 않았다. 확인은 적용 뒤의 상태만 본 것이다.
- 확인 SQL 안의 `create table`이 `rls_auto_enable()`의 이벤트 트리거를 통해 RLS를 켠 것이 맞는지는 사용자가 알려 준 `RLS=true`로만 알 수 있다. 이 SQL의 임시 테이블은 기본값으로 RLS가 꺼져 있으므로 `true`는 이벤트 트리거가 일했다는 뜻으로 읽었다(수동으로 켜는 문장은 SQL에 없다).
- `authenticated`(채점용 계정 JWT)로 같은 호출이 거부되는지는 여전히 확인하지 않았다(PLAN 7.1절, `tests/db/profiles.test.ts`의 `todo`).

## 2026-12-08 채점용 계정 5개의 로그인 확인(사용자가 직접 확인, 클로드는 화면을 보지 않음)

**이 절의 로그인 화면 결과는 사용자가 배포 앱에 직접 로그인해 알려 준 것이다. 클로드가 직접 본 것이 아니고, 사용자의 캡처도 보지 않았다.** 클로드는 비밀번호를 알지 못하며 대화에도 쓰이지 않았다.

### 사용자가 알려 준 결과(사용자 입력 원문, 2026-12-08 17:34:13 +0900의 대화 메시지)

> 채점용 계정 5개 로그인 확인했어. 응시자1부터 시크릿 창에서 앱에 직접 로그인했고, 5개 모두 위쪽 표시 이름과 역할이 맞게 나왔어(출제자1·2는 출제자, 응시자1~3은 응시자). 응시자1에서는 /profile/setup을 직접 입력해도 역할 선택 없이 첫 화면으로 돌아왔고, 로그아웃하면 로그인 칸이 다시 나왔어. 화면 아래에 a05237d와 1931 김예진이 보였어. 캡처는 응시자1 로그인 화면, profile/setup 접근 화면, 로그아웃 뒤 화면을 찍어 뒀어.

| 확인 | 범위 | 결과(사용자 확인) |
|---|---|---|
| 로그인 뒤 위쪽의 표시 이름과 역할 | 5개 계정 모두 | 출제자1·2는 「출제자」, 응시자1~3은 「응시자」로 맞게 나옴 |
| `/profile/setup`을 직접 입력 | 응시자1만 | 역할 선택 없이 첫 화면으로 돌아옴 |
| 로그아웃 | 응시자1만 | 로그인 칸이 다시 나옴 |
| 화면 아래의 `build-sha`와 `submitter` | 배포 앱 | `a05237d`, 「1931 김예진」 |

- 캡처 3장(응시자1 로그인 화면, `profile/setup` 접근 화면, 로그아웃 뒤 화면)은 사용자가 보관한다. 아직 `report/evidence/`에 넣지 않았다.
- 다른 4개 계정의 `/profile/setup` 접근과 로그아웃은 알려 준 내용에 없으므로 확인한 것으로 치지 않는다.

### 클로드가 따로 확인한 것

- 안내 전에(2026-12-08) 배포 앱 `https://quiz-contest-two.vercel.app`의 첫 화면과 `/login`이 HTTP 200이고, 첫 화면의 응답 HTML에 `build-sha`가 `a05237d`(당시 `origin/main`의 최신 커밋), `submitter`가 「1931 김예진」임을 확인했다. 로그인하지 않은 요청이다.
- 읽기 전용 `execute_sql`로 5개 계정의 마지막 로그인 시각을 조회했다(호출 결과의 조회 시각 2026-12-08 17:34:30 +0900). 이메일과 사용자 번호는 조회하지 않았다.

  ```sql
  select p.display_name as 표시이름, p.role as 역할, to_char(u.last_sign_in_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI:SS') as 마지막_로그인_한국시각, u.raw_app_meta_data->>'provider' as 제공자, to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI:SS') as 조회시각_한국 from public.qz_profiles p join auth.users u on u.id = p.user_id order by p.display_name;
  ```

  ```json
  [{"표시이름":"응시자1","역할":"player","마지막_로그인_한국시각":"2026-12-08 17:29:59","제공자":"email","조회시각_한국":"2026-12-08 17:34:30"},{"표시이름":"응시자2","역할":"player","마지막_로그인_한국시각":"2026-12-08 17:33:24","제공자":"email","조회시각_한국":"2026-12-08 17:34:30"},{"표시이름":"응시자3","역할":"player","마지막_로그인_한국시각":"2026-12-08 17:33:46","제공자":"email","조회시각_한국":"2026-12-08 17:34:30"},{"표시이름":"출제자1","역할":"setter","마지막_로그인_한국시각":"2026-12-08 17:33:00","제공자":"email","조회시각_한국":"2026-12-08 17:34:30"},{"표시이름":"출제자2","역할":"setter","마지막_로그인_한국시각":"2026-12-08 17:33:12","제공자":"email","조회시각_한국":"2026-12-08 17:34:30"}]
  ```

  5개 계정 모두 2026-12-08 17:29~17:33에 이메일 방식으로 로그인한 기록이 있다. 응시자1이 가장 먼저인 것도 사용자의 설명(「응시자1부터」)과 맞는다. **이 조회가 보여 주는 것은 로그인이 이뤄졌다는 점뿐이고**, 화면에 무엇이 나왔는지는 사용자의 확인에만 근거한다.
- 해석(추론): 로그인 뒤 위쪽의 표시 이름과 역할은 서버 코드가 secret 키로 `qz_profiles`를 읽어 보여 준다. 그 값이 맞게 나왔다는 것은 Vercel의 `SUPABASE_SECRET_KEY`가 동작한다는 뜻이다. U4에서 「배포에서 동작할 때 확인한다」고 미뤄 둔 부분이다. 클로드는 Vercel의 값을 보지 않았다.

## 2026-12-08 프로필을 만든 직후 위쪽에 표시 이름과 역할이 나오지 않음(고치기 전 기록)

**이 절은 고치기 전에 적었다.** 발견자는 사용자이고, 아래 증상은 사용자가 배포 앱에서 직접 본 것이다(클로드는 화면을 보지 않았다). 원인 조사와 수정은 이 기록을 커밋한 뒤에 한다.

- 기록 세션: 제목 「PLAN 7.1절 진행」, `local_a7a7c968-837b-47ee-961f-49088a3613ef`.
- 사용자의 보고가 대화에 들어온 시각: 2026-12-08 17:40:32 +0900(대화 기록의 타임스탬프). 이 절을 적은 시각: 2026-12-08 17:41:44 +0900.
- 고치기 전 커밋: `002fa1d`. `git log -1 --oneline` 출력 원문:

  ```text
  002fa1d docs: 채점용 계정 5개 로그인 확인 결과(사용자 확인)를 PLAN 7.1절과 REVIEW-LOG에 기록
  ```

  이 커밋이 배포된 앱에서 재현됐다(사용자가 본 화면 아래 `build-sha`가 `002fa1d`. 클로드도 2026-12-08 17:40:49 +0900에 배포 첫 화면의 `build-sha`가 `002fa1d`임을 확인했다). 관련 앱 코드(`src/app/auth/actions.ts`, `src/components/site-header.tsx`, `src/app/layout.tsx`)의 마지막 변경은 `3a83ed1`(2026-12-06 16:07:28 +0900)이다.

### 증상(사용자 입력 원문)

> GitHub 로그인으로 새 계정을 시험하다가 오류를 찾았어. 역할 선택 화면에서 출제자와 표시 이름 「깃허브출제자」를 고르고 시작하기를 누르면 첫 화면으로 이동하는데, 위쪽에 「깃허브출제자 (출제자)」가 안 나오고 첫 화면 링크와 로그아웃 단추만 보여. F5로 새로고침하면 그제야 이름이 나와. 프로필은 제대로 만들어졌고 위쪽 표시만 옛 상태로 남는 거야. 화면 아래 build-sha는 002fa1d였어.

### 증거 화면 4장

위치: `report/evidence/profile-header/`. **아직 저장소에 없다.** 사용자가 보관 중이며(2026-12-08 보고), 현재 위치는 전달받지 못했다. 아래 이름으로 이 폴더에 넣는다. 넣기 전에 이메일과 깃허브 계정 이름 같은 개인 식별 정보가 보이지 않는지 사용자가 확인한다.

| 파일 이름(예정) | 화면 |
|---|---|
| `01-role-select.png` | 역할 선택 화면 |
| `02-filled.png` | 출제자와 표시 이름 「깃허브출제자」를 입력한 화면 |
| `03-header-without-name.png` | 시작하기를 누른 뒤, 위쪽에 이름이 없는 첫 화면 |
| `04-after-reload.png` | F5로 새로고침한 뒤 이름이 나온 화면 |

### 틀린 곳과 클로드가 틀렸다는 증거

- 설계는 「모든 화면 위쪽에 첫 화면으로 가는 링크와 로그인한 사용자의 표시 이름과 역할, 로그아웃 단추를 둔다」(`docs/DESIGN.md` 9.4절)이고, 배포 앱은 프로필을 만든 직후의 첫 화면에서 이름과 역할이 없다.
- 틀리게 만든 판: 커밋 `3a83ed1`(클로드가 작성한 로그인·프로필 설정 화면과 위쪽 안내).
- 그 커밋 뒤의 보고(2026-12-06 16:07:45 +0900)는 「실제 계정으로 로그인하고 역할을 고르는 흐름은 아직 시험하지 못했습니다」라고 밝혔다. 틀린 것을 맞다고 보고한 것은 아니고, 시험하지 않은 흐름에 결함이 있었다.

### 규칙을 알린 곳

- `docs/DESIGN.md` 9.4절의 위 문장. 이 문장이 들어온 커밋은 `adc5e32`(2026-12-03 21:09:39 +0900)로, 틀린 코드(`3a83ed1`)보다 앞선다.
- 공고의 규칙인가: 11/26판(`docs/기말 과제 공고 261126.md`)에서 「위쪽에 이름과 역할을 보여야 한다」는 문구를 찾지 못했다(2.6.2항은 `logout` 단추 등 표지만 정한다). 12/4판이 더한 6건에도 해당하는 것이 없다(이 문서 2026-12-05 항목). 그래서 **이 결함은 공고의 규칙이 아니라 이 앱의 설계(9.4절)를 어긴 것**이다. 보고서 3.3절 5번에 쓸지는 이 점을 보고 판단한다.

### 아직 하지 않은 것

- 원인 조사와 수정, 직접 실행한 재현 결과(「고치기전」 증거 파일), 수정 뒤의 재시험. 아래에 이어서 적는다.

### 원인(고치기 전 코드를 실행해 확인)

- 시험: `tests/e2e-local/profile-header.spec.ts`(E-01~E-03, TEST-PLAN 2.6절). 로컬에서 빌드한 앱에 시험용 가짜 Supabase를 붙이고 깃허브 모양의 인증 왕복부터 「시작하기」까지 같은 경로를 밟는다. **실제 Supabase, 실제 깃허브, 배포 환경을 거친 시험은 아니다.**
- 고치기 전 실행: `node tests/evidence-run.mjs profile-header npm run test:e2e:local`, 커밋 `a51747b`(앱 코드는 `002fa1d`와 같다). 원문은 `report/evidence/profile-header/run-고치기전-a51747b-2026-12-08T08-44-06-505Z.txt`.
  - E-01 실패. 위쪽 안내의 글이 `첫 화면로그아웃`(기대: `깃허브출제자 (출제자)`). 사용자가 본 화면과 같다.
  - E-02(새로고침한 대조)는 통과. 프로필은 만들어졌고 위쪽 표시만 옛 상태였다는 뜻이다.
  - 같은 실행이 기록한 서버 액션 응답: 프로필 만들기는 `x-action-revalidated` **없음**, 쿠키 안 씀. 로그인과 로그아웃은 `x-action-revalidated: 1`, 쿠키 씀.
- 원인: 서버 액션의 `redirect`는 화면 안에서 이동한다. 공통 레이아웃(위쪽 안내)은 다시 그리라는 신호가 없으면 그대로 남는다. 로그인과 로그아웃은 쿠키를 쓰므로 Next.js가 레이아웃까지 다시 그리지만(`node_modules/next/dist/docs/app/getting-started/mutating-data.md`의 쿠키 설명), 프로필 만들기는 DB만 바꾸고 `revalidatePath`를 부르지 않았다. 채점용 계정 5개는 프로필이 이미 있어 이 액션을 거치지 않으므로, 앞서의 로그인 확인에서는 드러날 수 없었다.

### 고친 곳과 고친 뒤 확인

- 문서(먼저): 커밋 `13d6506` — `docs/DESIGN.md` 9.4절에 「위쪽에 보이는 값을 바꾸면서 쿠키를 쓰지 않는 액션은 이동 전에 `revalidatePath("/", "layout")`를 부른다」.
- 코드: 커밋 `bf94625`(2026-12-08 17:44:39 +0900) — `프로필만들기`에 `revalidatePath("/", "layout")`를 `redirect("/")` 앞에 넣었다. 바꾼 앱 코드는 `src/app/auth/actions.ts` 한 파일이다.
- 고친 뒤 실행: 원문은 `report/evidence/profile-header/run-고친뒤-0f78c65-2026-12-08T08-44-42-989Z.txt`(커밋 `0f78c65`는 `bf94625` 다음의 증거 저장 커밋이다). E-01~E-03 모두 통과. 프로필 만들기 응답이 `x-action-revalidated: 1`로 바뀌었다.
- `npm run lint`, `typecheck`, `npm test`(36개), `npm run build`도 통과했다.

### 아직 확인하지 못한 것

- **배포 앱에서의 확인.** 이 수정은 아직 푸시하지 않았다. 배포가 끝난 뒤 프로필이 없는 새 계정으로 사용자가 직접 확인해야 한다(시험에 쓴 깃허브 계정은 이미 프로필이 있다).
- 사용자의 증거 화면 4장은 아직 저장소에 없다.

### 배포 앱에서의 확인(사용자가 직접 확인, 클로드는 화면을 보지 않음)

**이 결과는 사용자가 배포 앱에서 직접 시험해 알려 준 것이다. 클로드가 직접 본 것이 아니고 캡처도 보지 않았다.** 사용자 입력 원문(2026-12-08 17:52:01 +0900의 대화 메시지):

> 배포 앱(39ec2db)에서 다시 시험했어. 대시보드에서 retest1@example.com 계정을 만들고 시크릿 창에서 이메일로 로그인했어. 역할 선택 화면에서 응시자와 표시 이름 「재시험응시자」를 고르고 시작하기를 눌렀더니, 새로고침 없이 위쪽에 「재시험응시자 (응시자)」가 바로 나왔어. 화면 아래에 39ec2db가 보였어. 캡처를 찍어 뒀어.

- 고친 커밋 `bf94625`가 들어 있는 배포 판 `39ec2db`에서, 프로필을 만든 직후 새로고침 없이 위쪽에 표시 이름과 역할이 나왔다. 클로드는 같은 날 17:46:49 +0900에 배포 첫 화면의 `build-sha`가 `39ec2db`로 바뀐 것을 확인했다.
- 캡처는 사용자가 보관한다. 아직 `report/evidence/profile-header/`에 없다.
- 확인한 로그인 방식은 **이메일**이다. 깃허브 로그인으로 같은 흐름을 배포 앱에서 다시 확인하지는 않았다(두 방식 모두 로그인 뒤에는 같은 「프로필 만들기」 액션을 거친다).
- 클로드의 읽기 전용 조회(조회 시각 2026-12-08 17:52:15 +0900, 이메일과 사용자 번호는 조회하지 않음): 표시 이름 「재시험응시자」, 역할 `player`, 로그인 방식 `email`, 프로필 생성 17:51:33 +0900. 이 조회는 프로필이 만들어진 것만 보여 주며 화면 표시를 확인한 것은 아니다.

### 시험 계정이 DB에 남는다

프로필은 트리거(`qz_profiles_guard`)가 삭제를 막고, 사용자 계정도 프로필이 있으면 지울 수 없다(`on delete restrict`). 그래서 이번 시험으로 만든 계정 2개가 DB에 계속 남는다.

| 표시 이름 | 역할 | 로그인 방식 | 만든 일 |
|---|---|---|---|
| 깃허브출제자 | `setter` | 깃허브 | 결함을 발견한 시험(2026-12-08 17:39:27 프로필 생성) |
| 재시험응시자 | `player` | 이메일(`retest1@example.com`, 실제로 쓰이지 않는 예시 주소) | 수정 확인(2026-12-08 17:51:33 프로필 생성) |

채점용 계정 5개와 합쳐 `qz_profiles`는 2026-12-08 17:52:15 기준 7행이다. 두 표시 이름은 가상의 이름이다. 이 두 계정이 대회를 열거나 응시하면 목록과 순위표에 표시 이름이 보이게 된다.

남는 계정의 영향: DB 시험 `tests/db/profiles.test.ts`의 R-01이 `qz_profiles` 전체가 채점용 5행이라고 가정하고 있었다. 2026-12-08에 `npm run test:db`를 돌리니 2개가 실패했다(12개 중 10개 통과, 2개 `todo`). 받은 값에 「깃허브출제자」와 「재시험응시자」가 더 있었다. 앱이나 DB의 결함이 아니라 시험의 가정이 틀려진 것이다. 채점용 이름의 5행만 읽어 비교하도록 시험을 고쳤고, 다시 돌려 12개 통과, 2개 `todo`였다.

## 2026-12-08: 1단계 배포 앱 시험(H-10, H-14, H-15, 표지)의 방법 변경

시험 코드를 쓰기 전에 문서와 다르게 해야 하는 곳을 확인해 `docs/TEST-PLAN.md`를 먼저 고쳤다(공고 변경이 아니라 시험 방법의 변경이다).

| 바꾼 것 | 이유 |
|---|---|
| 판 확인(2.1절): `build-sha` = `HEAD` → `build-sha` = `origin/main`이고 배포에 영향을 주는 파일이 로컬과 같음 | 문서·시험 코드만 커밋해도 `HEAD`가 배포 판과 달라져 푸시 전에는 시험을 돌릴 수 없다 |
| H-15, T-03은 사용자가 직접 실행(`@계정`, `npm run test:e2e:login`) | 클로드는 실제 서비스의 로그인 칸에 계정 정보를 넣지 않는다. 클로드의 확인은 로컬 앱 + 가짜 계정까지다 |
| H-10: `sb_secret_`, `sk-or-`는 키 모양(접두사 뒤 10자 이상)으로 검색 | 로컬 빌드의 브라우저 번들에 `supabase-js`의 코드 `startsWith("sb_secret_")`가 있어, 접두사만 찾으면 키가 없어도 항상 실패한다 |
| H-10: 내려받는 범위를 「HTML이 참조하거나 브라우저가 받은 파일」로 적고, 로컬 빌드 전체 검색을 보충으로 둠 | 배포 앱의 정적 파일 목록은 밖에서 얻을 수 없고, 로그인해야 보이는 화면의 파일은 로그아웃 상태의 HTML에 없을 수 있다 |
| H-14: 코드가 없거나 틀리면 `/login?error=github`, 성공하면 `/`(E-04 추가) | 기대 결과가 「모두 `/`」였는데, 실제 인증 코드 없이 배포 앱에 보내는 요청은 로그인 실패 갈래라 `next`를 쓰지 않는다. 성공 갈래는 로컬 + 가짜 Supabase로 확인한다 |
| T-01, T-03의 대회 표지는 2단계에서 확인 | 대회 만들기와 목록은 2단계에 만든다 |
| H-01·H-02의 `authenticated` 변형은 `tests/db/*.login.test.ts`로 나누고 사용자가 직접 실행(`npm run test:db:login`) | 계정 비밀번호로 로그인해야 한다. 클로드는 가짜 Supabase로만 시험 코드를 확인한다 |

## 2026-12-08: 1단계를 닫기 전의 DESIGN 대조(PLAN 2.2절)

DESIGN 2~4장, 8장, 9.1·9.4·9.5절, 12~14장 가운데 1단계에 해당하는 부분을 `src/`와 대조했다(클로드).

| 어긋난 곳 | 처리 |
|---|---|
| 9.1절은 로컬에서 커밋 번호 값이 없으면 「로컬」로 보인다고 했는데, `src/app/layout.tsx` 12행은 영문 `local`을 넣었다(`8ef717a`부터. CLAUDE.md의 「화면 문구는 한글」에도 어긋남). 배포 앱에는 커밋 번호가 들어오므로 배포 화면에는 보이지 않는다. 실행해서 본 출력: `report/evidence/stage1-check/run-고치기전-6a8c7d2-2026-12-08T09-17-06-988Z.txt`의 `build-sha=local` | 코드를 고친다(이 기록을 커밋한 다음) |
| 12장의 코드 구조에 `proxy.ts`, `app/auth/actions.ts`, `components/` 3개, `lib/redirect.ts`가 없다 | DESIGN에 더함 |
| 9.5절의 `result` 위치에 프로필 설정 화면이 없다(코드에는 있음) | DESIGN에 더함 |
| 13장은 예상하지 못한 서버 오류에 「실패: 잠시 뒤 다시 시도하세요」를 보인다고 했는데, 화면을 그리다 난 오류(예: `lib/auth.ts`의 프로필 조회 실패)를 받는 `error.tsx`가 없다. 이때 어떤 화면이 나오는지는 확인하지 않았다 | 2단계에서 `error.tsx`를 만든다 |
| 9.4절의 사용 순서 안내가 로그인한 첫 화면에는 없다(로그인한 첫 화면은 아직 자리 표시) | 2단계에서 대회 목록과 함께 넣는다 |

확인하지 못한 것: Vercel의 환경 변수 적용 범위(Production, Preview)와 Supabase Auth의 설정값은 클로드가 볼 수 없다.

## 2026-12-09: 2단계(출제) 시작 전 DESIGN 보충

공고가 바뀐 것이 아니라 2단계 코드를 쓰기 전에 설계가 비워 둔 곳을 정했다(CLAUDE.md의 「문서부터 고친다」). 고친 곳은 `docs/DESIGN.md`뿐이고 코드는 아직 없다.

| 정한 것 | 이유 | DESIGN에서 고친 곳 |
|---|---|---|
| 선택지 200자, 판단 기준 300자, 근거 문장 1000자, 근거 출처 300자 상한과, 공백만인 판단 기준·근거·출처는 `null`로 저장 | TEST-PLAN B-10이 「나머지 길이 상한은 DESIGN에 없다」고 남겨 둔 것을 채운다. 상한이 없으면 아주 긴 입력이 그대로 저장된다 | 5.2절 `qz_questions`, `qz_contests` 행 |
| 대회 단계 경계: 시작·종료 시각 정각은 진행 중, 정답 공개는 `종료 + 5분` 정각부터 | 응시 시작 조건(5.5절 3번 양 끝 포함)과 같은 경계를 쓰려고 | 5.2절 |
| `qz_normalize`는 자바스크립트 `\s`와 같은 공백 집합을 SQL에 직접 적는다 | Postgres의 `\s`와 `btrim`은 `U+00A0`, `U+3000` 같은 공백을 TypeScript와 다르게 처리할 수 있다. DESIGN 5.3절은 두 구현이 같은 결과를 내야 한다고 했다 | 5.2절 |
| 시작 시각을 바꾸는 수정도 새 시각이 `now()`보다 뒤여야 함 | 시작 전 수정으로 시작 시각을 과거로 바꾸면 대회가 바로 시작되는 우회가 된다 | 5.3절 |
| `qz_delete_contest`(화면 없음)와 `qz_contests_public(contest?)` | 시험으로 만든 시작 전 대회를 정리하려면 지울 수단이 필요한데 `service_role`에 삭제 권한을 주고 싶지 않다. 대회 화면의 머리가 목록과 같은 단계 계산을 써야 한다 | 5.4절 |
| 승인 막힘 사유는 `문항 N번`으로 가리키고 본문은 싣지 않는다 | `result`는 카드 밖이다. 본문이 카드 밖에 나오면 「한 카드 안에 다른 초안의 본문이 없다」(공고 2.6.10항) 점검이 헷갈릴 수 있다 | 5.4절 |
| 시각 칸은 글 칸, 카드의 고치기 폼은 만들지 않음, `ai-draft`는 자료 폼 안에 둠 | 두 시각 형식을 모두 시험하려면 글 칸이어야 한다. 고치기 폼은 같은 표지를 가진 칸을 둘로 만든다. `ai-draft`가 `source-text`의 현재 값을 읽어야 한다 | 9.2절 |
| `src/app/error.tsx`를 만들고 다시 시도 함수 이름은 `retry` | 1단계 대조에서 찾은 빠진 곳(위 2026-12-08 항목). 설치된 Next.js 16.5 문서가 `reset`이 아니라 `retry`라고 적었다 | 13장 |

확인하지 못한 것: Vercel 요금제의 함수 실행 시간 한도(DESIGN 15장 8번)는 AI 초안을 만들 때 확인한다.

### 2026-12-09: 2단계 코드를 쓰며 DESIGN과 다르게 한 곳

| 코드에서 한 것 | DESIGN의 원래 문장 | 이유 | 고친 곳 |
|---|---|---|---|
| 모델 후보는 출력이 텍스트뿐이고 입력에 텍스트가 들어 있으면 받는다 | 「입력과 출력이 모두 텍스트인 모델만」 | 이름이 정해진 첫 후보 `nvidia/nemotron-3.5-super-vl:free`가 입력으로 이미지·영상도 받는다(OpenRouter 모델 목록의 `architecture.input_modalities`로 본 것, 2026-12-09). 원래 문장대로면 첫 후보가 빠진다 | DESIGN 10.1절 |
| 정답 번호 칸을 `type="number"`로 둔다 | 칸의 형식을 정하지 않았다 | 숫자만 받게 하되 범위(1~4) 검사는 브라우저에 맡기지 않고 서버와 DB가 한다 | DESIGN 9.2절 |
| 대회 화면에 `maxDuration = 60`, AI 호출 전체 50초, 시도마다 20초 | 「숫자는 한도를 확인한 뒤 정한다」 | 코드에 값이 필요했다. 계정의 실제 한도는 클로드가 볼 수 없어 **확인하지 못했다**. 배포 뒤 `ai-draft`를 눌러 확인한다 | DESIGN 10.1절 |

확인한 것: 단위 시험 70개, typecheck, lint, build는 로컬에서 통과했다(2026-12-09, 커밋 `ebfaeac`). 0003 마이그레이션은 아직 운영 DB에 적용하지 않았고, 실제 DB와 화면 시험은 적용 뒤에 한다.

### 2026-12-10: 0003 적용 뒤 실제 DB 시험에서 찾은 것

| 찾은 것 | 처리 |
|---|---|
| `qz_normalize`는 `service_role`에 실행 권한이 있는데도 직접 부르면 403 `permission denied for function qz_trim`. 0003이 도우미 `qz_trim`의 권한을 회수했고 `qz_normalize`는 호출자 권한으로 돌았기 때문. 로컬 PGlite 시험과 확인 SQL은 권한 표시(`has_function_privilege`)만 보고 직접 호출은 하지 않아 놓쳤다. 앱 코드는 이 함수를 직접 부르지 않는다 | 마이그레이션 0004(`security definer`). DESIGN 5.2절. 증거 `report/evidence/stage2-normalize/` |
| 없는 문항을 승인·삭제하면 「문항」이 아니라 「대회를 찾을 수 없습니다」 | 0003의 주석에 적은 동작이라 고치지 않음. 시험의 기대값이 틀렸던 것을 고침 |

확인 SQL(통과 53, 실패 0)은 사용자가 SQL Editor에서 실행해 붙여 넣은 것이다(`report/evidence/stage2-db/check-0003-사용자확인-2026-12-10.txt`).

0003 적용 성공(`stage2-db/01-0003-applied-success.png`)과 확인 SQL 결과(`stage2-db/02-check-0003-result.png`)의 화면은 사용자가 캡처해 넣었고 클로드가 이미지를 열어 확인했다(2026-12-11). 위의 「사용자 확인」은 캡처를 받기 전에 적은 것이다.

### 2026-12-11: 보이지 않는 공백 글자가 붙여 넣기에서 빠짐

0004 적용 뒤 정규화 비교에서 `U+2028`, `U+2029`만 달랐다. 운영 DB의 함수 본문에 두 글자가 없었다(읽기 전용 조회). 마이그레이션 0005가 이스케이프로 다시 정의한다. 0004 이후의 마이그레이션에 보이지 않는 특수 글자가 있으면 `npm test`가 실패한다(`src/lib/migrations.test.ts`). 0005를 쓰는 동안에도 클로드가 넘긴 이스케이프(`\u....`)가 도구를 거치며 실제 글자로 바뀌어, 코드 번호로 변환하는 스크립트로 고친 뒤 파일의 글자를 세어 확인했다. DESIGN 5.2절.

### 2026-12-11: AI 시도의 시간 상한이 본문 읽기에 걸리지 않음

실제 키로 처음 호출했을 때 상한 20초인데 30초 걸린 시도가 성공했다. 타이머가 응답 머리글을 받으면 꺼졌고, OpenRouter는 머리글을 3초쯤에 먼저 보낸다. 타이머를 본문 읽기까지 걸고 시도 상한을 35초로 올렸다(DESIGN 10.2절). 로컬 확인만 했고 배포 환경의 60초 허용은 아직 확인하지 않았다.

### 2026-12-11: 배포 앱의 AI 초안이 실패했는데 원인을 알 수 없음(사례 7, 고치기 전)

- 현상: 배포 앱(`3fc27c4`)에서 출제자1이 `ai-draft`를 누르자 「실패: AI 응답을 쓸 수 없었습니다. …」. 사용자가 2026-12-11 00:56에 캡처했다(`report/evidence/stage2-ai-fail/01-deploy-ai-failed-3fc27c4.png`, 화면에 `build-sha`는 잡히지 않음). 같은 자료의 로컬 호출은 성공했었다.
- 틀린 곳: `src/lib/ai.ts`. 401 같은 응답 코드, 시간 초과, 연결 오류, 응답 형식 오류가 모두 같은 화면 문구가 되고, 화면 문구는 마지막 모델의 결과만 반영한다. 그래서 사용자 화면만으로는 원인을 가를 수 없다. 틀린 코드를 만든 커밋 `ebfaeac`.
- 배포에서 왜 실패했는지는 이 기록을 쓰는 시점에 **확인 전**이다.

### 2026-12-11: 사례 7의 원인 확인과 수정

- Vercel Runtime Logs(`3fc27c4`, 00:56:17): 모델 4개가 모두 `이유: "연결"`이고 시각 차이가 1ms다. 시도 기록이 있으니 키는 비어 있지 않았고, 429와 시간 초과도 아니다. 「모델 목록 조회 실패」 줄이 없다.
- 재현(`a8ae1c9`, 고치기 전): 가짜 키에 말줄임표 한 글자를 넣으면 같은 모델 4개가 같은 순서로 「연결」이 되고 화면 문구도 같다(0.07초).
- 판단: Vercel의 `OPENROUTER_API_KEY` 값에 HTTP 머리글에 쓸 수 없는 글자가 있다고 **추정**한다. Vercel에 있는 값은 클로드가 볼 수 없으므로, 값을 다시 넣고 새 배포에서 성공하는지로 확인한다.
- 수정(`0de339f`): 실패 원인을 화면 문구와 서버 로그에 구분해 남긴다(DESIGN 10.2절). 429만 따로 쓰던 「AI 요청이 많아 …」 문구는 「(원인: 응답 429)」로 바꿨다.
- 확인: 단위 시험 87개, 타입 검사, lint, 빌드, E 시험 12개, 로컬에서 실제 OpenRouter 호출 1회 성공. 배포 앱에서는 **아직 확인하지 않았다**.

### 2026-12-11: 사례 7의 배포 확인

- 사용자가 Vercel의 `OPENROUTER_API_KEY`를 다시 넣었고, `0678cbc`를 배포한 뒤 같은 대회에서 `ai-draft`를 눌러 「초안 5개를 만들었습니다」가 나왔다(사용자 캡처, `build-sha` `0678cbc`). DB에도 초안 5개, 승인 0개, 근거의 출처가 빈 것 5개가 있다(클로드가 읽기 전용 조회).
- 키 값 다시 넣기와 앞뒤를 정리하는 코드가 함께 배포되어 둘 중 어느 것이 효과였는지는 가를 수 없다. 키 값 문제였다는 추정과는 맞는다.

### 2026-12-11: AI 초안을 승인할 방법이 없던 것(사례 6)

- 배포 앱 `0678cbc`에서 AI 초안 5개의 근거의 출처가 비어 있었고, 승인하면 「막힘: 문항 1번: 근거의 출처가 비어 있습니다」였다(사용자 캡처). 채울 칸이 없었다.
- 원인: 2026-12-09에 「2단계에서는 고치기 폼을 만들지 않는다」고 정하면서, AI가 출처를 채우지 않는다는 10.3절과 맞물리는 것을 놓쳤다.
- 수정(`d4b7952`): 시작 전의 초안 카드에 출처 입력 칸과 「출처 저장」 단추(표지 없음). DESIGN 9.2절을 먼저 고쳤다. DB 변경은 없다.
- 확인: 고치기 전에 실패하던 화면 시험이 통과, E 시험 13개, 단위 시험 87개, DB 시험 45개, 타입 검사, lint, 빌드. 배포 앱에서는 **아직 확인하지 않았다**.

### 2026-12-11: 사례 6의 배포 확인

- 배포 앱 `272f893`에서 사용자가 문항 1의 출처를 저장하고 승인했다. 「승인했습니다」, 「승인된 문항: 1개」, 승인 취소 단추를 캡처로 확인했다. DB에도 승인 1개와 출처 값이 있다(클로드가 읽기 전용 조회).

## 2026-12-11: 3단계(응시) 시작 전 DESIGN 보충과 TEST-PLAN의 어긋남

공고가 바뀐 것이 아니다. 3단계 코드를 쓰기 전에 설계가 비워 둔 곳을 정했고, 문서끼리 어긋난 곳 1건을 고쳤다. 고치기 전 판은 커밋 `6ea2b29`다. 코드는 아직 없다.

### 어긋난 곳

- `docs/TEST-PLAN.md` 2.3절과 5절은 순위와 시각 경계를 「응시 행을 secret 키로 직접 넣는」 방법으로 만든다고 적었다. DESIGN 4.1절과 마이그레이션 0001·0003은 `service_role`에 읽기 권한만 준다. 그대로는 실행할 수 없는 계획이었다. 실행하기 전에 설계를 정리하다 찾았고, 이 문장으로 코드나 시험을 만든 적은 없다.
- 확인(클로드의 읽기 전용 조회, 2026-12-11 02:07 KST): `public`의 `qz_contest_sources`, `qz_contests`, `qz_profiles`, `qz_questions` 4개 테이블 모두 `has_table_privilege('service_role', …)`가 select만 참이고 insert, update, delete는 거짓.
- 처리: 권한은 늘리지 않는다. 시각을 직접 넣는 시험은 로컬 PGlite와 롤백되는 확인 SQL로 옮겼다(TEST-PLAN 2.7절).

### 새로 정한 것

| 정한 것 | 이유 | DESIGN에서 고친 곳 |
|---|---|---|
| 정답 공개 전 `my-answer-row`에는 문항 번호와 고른 선택지만, 본문은 공개 뒤 | 본문에 「정답」 같은 낱말이 있으면 공고 2.6.7항에 걸린다 | 9.2절 |
| 응시 행 삭제 거부, 제출 뒤 답 추가 거부, `leave_count`는 1씩만 | 함수를 거치지 않은 변경도 규칙을 어기지 못하게 하려는 것(설계 원칙 1) | 5.3절 |
| 응시 함수의 돌려주는 모양, `qz_attempts`만 `select` 권한 | 서버 코드와 DB가 같은 모양을 써야 하고, 정답이 응답에 없는지 한 곳에서 볼 수 있게 | 5.4절 |
| 선택지 섞기는 문항을 참조하는 하위 질의로 | 참조하지 않으면 한 번만 계산되어 모든 문항이 같은 순서가 될 수 있다 | 5.4절 |
| 제출 단추는 화면 코드가 준비된 뒤에 켬 | 준비 전의 누름은 브라우저의 기본 폼 전송이 된다 | 9.3절 |

사용자가 「한 화면 한 문항」을 요청했으나 공고 12/4판 2.6.6항(문항 전체를 한 화면, 「다음」 단추 없음)과 어긋남을 알렸고, 사용자가 전체 한 화면으로 정했다(2026-12-11 대화).

## 2026-12-11: 3단계(응시) 구현의 파일 이름이 계획과 다름

- `docs/PLAN.md` 7.3 작업 순서 2번은 `src/lib/timer.ts`와 `src/lib/leave.ts`를 두기로 적었는데, 클로드는 두 함수를 `src/lib/attempt-screen.ts` 한 파일에 만들었다. 문서를 먼저 고치지 않고 코드를 커밋해(`d259072`) CLAUDE.md의 「문서와 다르게 만들어야 하면 코드를 고치기 전에 문서부터 고친다」를 어겼다. 계획은 `370adb3`의 것이다.
- 클로드가 커밋 뒤 문서 대조에서 찾았다. 동작의 차이는 없다. 처리: PLAN의 파일 이름을 실제에 맞췄다(코드는 그대로).

## 2026-12-11: 이탈 기록을 0.5초 늦춰 보냄

- 새로 고침을 하면 이탈 횟수가 늘었다(`report/evidence/INDEX.md` 사례 8, 코드 `d259072`). 공고 2.2절 8번과 FR-33은 「다른 탭이나 창으로 옮겨 감」을 세라고 한다.
- DESIGN 11장에 0.5초 늦춰 보내는 것과 그 한계(탭 닫기, 같은 탭에서 다른 주소로 가기는 세지 않음)를 적었고, TEST-PLAN R-14에 새로 고침을 넣었다. 사용자가 이 방식을 승인했다(2026-12-11 대화, 승인 때 알린 한계는 탭 닫기).

## 2026-12-11: 선택지 값을 화면 위치로 바꿈

- DESIGN은 「번호는 정답과 무관하므로 노출해도 정답이 새지 않는다」고 적었으나 틀렸다. AI 초안 실행 기록에서 5문항의 정답이 모두 1번이었고, 응시 화면의 `value`가 섞기 전 번호라서 값만 보고 맞힐 수 있었다(공고 2.3절 1번, 2.2절 7번, `report/evidence/INDEX.md` 사례 9).
- 검토 에이전트(quiz-security-reviewer)가 지적하고 클로드가 재현했다. DB 함수와 마이그레이션은 바꾸지 않고, 서버 코드가 화면 위치를 원래 번호로 되돌린다.

## 2026-12-11: 일정 변경

- 사용자 결정: 앱 코드 동결 목표를 12/12(토) 밤으로 당기고, 12/13(일)에 제출 준비까지 끝내며 12/14(월)는 예비일로 둔다. PLAN 1, 8, 10, 11절을 고쳤다. 공고의 마감(12/14 23:59)은 그대로다.

## 2026-12-11: TEST-PLAN T-06 바로잡음

- T-06은 「T-05의 표지 + 순위표·이탈 횟수」였으나, 응시가 있는 대회는 이미 시작해서 T-05의 입력·저장·승인 표지가 나올 수 없다(공고 2.2절: 시작 뒤에는 고칠 수 없음). 배포 앱 점검에서 확인하고 T-06을 시작 뒤 화면에 맞게 고쳤다. 앱은 바꾸지 않았다.

## 2026-12-11: 시작 시각의 동시 요청을 한계로 둠

- DB 검토 에이전트(quiz-db-reviewer)의 지적 D-1. 클로드가 SQL을 다시 읽어 원인을 확인했고 재현하지는 않았다: 「시작 전」 판정의 `now()`는 트랜잭션이 시작한 시각이고 `qz_start_attempt`는 대회 행을 읽을 때 잠그지 않는다.
- 사용자 결정: 고치지 않는다. DESIGN 15장의 한계에 적고 보고서에 해결하지 못한 문제로 쓴다. 앱과 DB는 바꾸지 않았다.

## 2026-12-11: 접근 설정 변경 시험을 「바꿨다가 되돌리기」로 바꿈

- PLAN 7.4절은 접근 설정을 개선하는 쪽으로 바꿔 그대로 두기로 했다. 사용자가 바꿀 설정, 바꾸기 전 값, 되돌리는 방법을 먼저 보고 승인한 뒤, 되돌려서 원래대로인지 확인하도록 정했다.
- 대상은 `qz_contest_sources`의 `service_role` 읽기 권한이다. 권한을 줄이는 방향이라 노출이 늘지 않고, 되돌리기 전까지 출제자의 대회 화면만 자료를 읽지 못한다. 공고 3.3절 4번은 「바꾼」 대화 화면을 요구하며 유지 여부는 정하지 않는다(12/4 판).

## 2026-12-11 보안 조언의 유출 비밀번호 검사 경고를 한계로 기록

- 나온 곳: Supabase MCP `get_advisors`(보안)의 `auth_leaked_password_protection`(WARN). 단계 2·3 확인을 다시 돌리다가 읽었다.
- 확인: 공식 문서(`https://supabase.com/docs/guides/auth/password-security`)에 「Leaked password protection is available on the Pro Plan and above.」라고 적혀 있다. 대시보드의 안내 문구와 FREE 요금제 표시는 사용자가 넣은 캡처 2장(17:20)을 클로드가 읽어 확인했다.
- 결정(사용자): 설정을 바꾸지 않고 해결하지 못한 문제로 기록한다.
- 고친 곳: `docs/DESIGN.md` 15장 「한계」에 한 줄, `README.md` 「알려진 한계」, `report/OUTLINE.md` 7절. 근거 `report/evidence/stage4-leaked-password/`. 코드는 바꾸지 않았다.

## 2026-12-11: 사용 순서 안내를 로그아웃 상태의 첫 화면에만 두도록 설계를 바꿈

- DESIGN 9.4절은 사용 순서 안내를 「대회 화면과 첫 화면」에 쓴다고 적었다(`adc5e32`). 만든 앱은 로그아웃 상태의 첫 화면에만 둔다(`3a83ed1`부터, `src/app/page.tsx`).
- 1단계의 DESIGN 대조(위 2026-12-08 항목)에서 로그인한 첫 화면에 안내가 없는 것을 적고 2단계에서 넣기로 했으나 넣지 않았다. 대회 화면에 없는 것은 그때 적지 않았다.
- 2026-12-11에 보고서 4장 초안을 쓰다가 클로드가 코드와 배포 화면 캡처(`be0f818`의 첫 화면, 대회 화면)를 대조해 찾았다.
- 사용자 결정: 앱은 그대로 두고 설계를 실제 동작에 맞춘다. 공고에서 이 안내가 나오는 곳은 3.3절 8번(보고서 본문에 화면 구성의 안내를 적음)이고, 앱에 어느 화면에 두라고 정하지 않는다. 앱 코드는 바꾸지 않았다.
- 고치기 전의 문장과 코드는 `a9fa752`에 그대로 있다. `report/evidence/INDEX.md`의 사례로는 올리지 않았다.

## 2026-12-12: quiz-doc-checker 지적에 따른 문서 수정

- 근거와 지적별 판단은 `report/agent-findings.md`의 C-1~C-14에 있다. 앱 코드는 바꾸지 않았다(2026-12-12부터 동결).
- PLAN 6단계의 제출용 복제 명령에 `--no-local`을 더했다. 공고 4.1절 4번의 명령 그대로는 커밋 이력에 없는 개체가 zip에 들어간다.
- TEST-PLAN 2.4절의 장시간 자동 시험(`test:long`)은 만들지 않았다. 계획과 다르게 한 것을 TEST-PLAN과 PLAN에 적었다.
- PLAN 2.4절과 TEST-PLAN의 세션 제목 규칙은 지키지 않았다. 그 사실을 적었다.
- PRD와 PLAN의 앱 코드 표에 `db/checks/*.sql`을 더했다. 문서(`docs/`, `report/` 등)가 아닌 파일은 모두 앱 코드이다.
- PRD의 작성 당시 상태 문장에 지금 상태를 덧붙였다.
