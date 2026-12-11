# 5. MCP를 이용한 확인

**요약**

이 장은 MCP로 한 확인 3가지를 대화 화면과 함께 설명한다. 첫째, Playwright MCP로 배포 앱의 첫 화면과 응시 화면을 읽고, 응시 화면의 새로 고침 동작을 시험했다. 둘째, Supabase MCP의 읽기 전용 연결로 테이블 6개의 접근 설정을 조회했다. 셋째, 클로드에게 시켜 테이블 권한 하나를 회수했다가 되돌렸다. 회수한 동안 서버의 secret 키 읽기는 403으로 거절됐고, 되돌린 뒤에는 200으로 돌아왔다. 세 확인은 모두 2026년 12월 11일에 세션 「응시 기능 구현」에서 했다.

## 5.1 Playwright MCP의 기능 시험

클로드는 Playwright MCP로 배포 앱을 직접 열었다. 먼저 첫 화면으로 이동했다. 다음으로 화면의 `data-testid` 값을 읽었다. 읽은 값은 `build-sha`, 제출자, 대회 링크 수이다. 결과는 `build-sha` `7541ea6`, 제출자 「1931 김예진」, 대회 2개였다(그림17).

![Playwright MCP로 첫 화면을 읽은 대화 화면](../evidence/stage4-access/03-playwright-home-result.png)

그림17. 첫 화면 시험의 Playwright MCP 호출과 결과(`report/evidence/stage4-access/03-playwright-home-result.png`)

이어서 한 대회의 응시 화면으로 이동했다. 문항 수, 문항마다의 선택지 수, 제출 단추, 정답 표시 수를 읽었다. 문항은 5개였고 선택지는 문항마다 4개였다. 제출 단추가 있었다. 정답 표시인 `correct-choice`는 0개였다(그림18). 표15는 두 화면에서 읽은 값을 모은 것이다. 이 시험은 화면을 읽기만 했고 답안을 내지 않았다.

![Playwright MCP로 응시 화면을 읽은 대화 화면](../evidence/stage4-access/04-playwright-attempt-open.png)

그림18. 응시 화면 시험의 Playwright MCP 호출과 결과(`report/evidence/stage4-access/04-playwright-attempt-open.png`)

표15. Playwright MCP 시험에서 읽은 값

| 화면 | 확인한 것 | 읽은 값 |
|---|---|---|
| 첫 화면 | `build-sha` | `7541ea6` |
| 첫 화면 | 제출자 | 1931 김예진 |
| 첫 화면 | 대회 링크 수 | 2개 |
| 응시 화면 | 문항 수와 선택지 수 | 5문항, 문항마다 4개 |
| 응시 화면 | 제출 단추 | 있음 |
| 응시 화면 | `correct-choice` 수 | 0개 |

같은 날 새로 고침이 화면 이탈로 세지는지도 배포 앱 `be0f818`에서 시험했다. 클로드는 Playwright MCP로 응시 화면을 거듭 다시 열고, Supabase MCP로 저장된 이탈 횟수를 조회했다(그림19). 10초 동안 가만히 두면 21 그대로였고, 새로 고침 1번 뒤에도 21이었다. 5번을 더 하자 23이 됐다(그림20). 새로 고침을 세지 말아야 하므로 이것은 결함이었다. 고친 과정은 6.2.2에 있다.

![새로 고침 시험의 Playwright MCP 호출 목록](../evidence/stage3-reload-leave/04-conversation-playwright-calls.png)

그림19. 새로 고침 시험의 Playwright MCP 호출 목록(`report/evidence/stage3-reload-leave/04-conversation-playwright-calls.png`)

![새로 고침 시험의 결과 표](../evidence/stage3-reload-leave/02-conversation-reload-count-table.png)

그림20. 새로 고침 시험의 결과(`report/evidence/stage3-reload-leave/02-conversation-reload-count-table.png`)

## 5.2 Supabase MCP의 접근 설정 확인

접근 설정은 Supabase MCP의 `execute_sql`로 조회했다. 이 연결은 읽기 전용이다. 조회는 테이블마다 RLS 켬 여부, RLS 강제 여부, 정책 수를 물었다. `anon`, `authenticated`, `service_role`의 읽기, 삽입, 갱신, 삭제 권한도 함께 물었다. 그림21은 입력한 SQL과 도구가 돌려준 결과이다. 표16은 그 결과를 표로 옮긴 것이다.

![Supabase MCP로 접근 설정을 조회한 대화 화면](../evidence/stage4-access/01-supabase-mcp-read.png)

그림21. 접근 설정 조회의 Supabase MCP 호출과 결과(`report/evidence/stage4-access/01-supabase-mcp-read.png`)

표16. 테이블별 RLS와 권한(2026년 12월 11일 조회)

| 테이블 | RLS 켬 | RLS 강제 | 정책 수 | `anon` | `authenticated` | `service_role` |
|---|---|---|---|---|---|---|
| `qz_profiles` | 예 | 예 | 0 | 없음 | 없음 | `select` |
| `qz_contests` | 예 | 예 | 0 | 없음 | 없음 | `select` |
| `qz_contest_sources` | 예 | 예 | 0 | 없음 | 없음 | `select` |
| `qz_questions` | 예 | 예 | 0 | 없음 | 없음 | `select` |
| `qz_attempts` | 예 | 예 | 0 | 없음 | 없음 | `select` |
| `qz_responses` | 예 | 예 | 0 | 없음 | 없음 | 없음 |

테이블 6개 모두 RLS가 켜져 있었고 강제도 켜져 있었다. 정책은 하나도 두지 않았다. 브라우저가 쓰는 역할인 `anon`과 `authenticated`에는 권한이 없었다. 서버 코드가 쓰는 `service_role`에는 읽기만 있었다. `qz_responses`는 `service_role`도 직접 읽지 못했다. 쓰기는 DB 함수를 거친다(3.2절).

## 5.3 접근 설정 변경

접근 설정 변경은 사용자가 클로드에게 시켜서 했다. 클로드는 바꿀 설정, 바꾸기 전 값, 되돌리는 방법을 먼저 보였다. 사용자는 이것을 보고 승인했다. 변경에는 쓰기 연결 `supabase-write`를 잠시 사용했다. 대상은 출제자의 자료를 담는 `qz_contest_sources`이다. 바꾼 것은 `service_role`의 읽기 권한 하나이다. 표17은 단계마다의 권한과 서버 쪽 읽기 결과를 보인다.

표17. 접근 설정 변경의 단계와 결과(2026년 12월 11일 15:25:27~15:25:38, 한국 시각)

| 단계 | 실행한 SQL | `service_role` 읽기 권한 | secret 키 GET 결과 | 화면 |
|---|---|---|---|---|
| 바꾸기 전 | — | 있음 | 200, 행 2개 | — |
| 회수 | `revoke select on public.qz_contest_sources from service_role;` | 없음 | 403, `42501` | 그림22, 그림23 |
| 되돌리기 | `grant select on public.qz_contest_sources to service_role;` | 있음 | 200, 행 2개 | 그림24, 그림25 |

먼저 읽기 권한을 회수했다. 클로드는 SQL 실행 결과에서 `service_role` 읽기가 `false`인 것을 확인했다(그림22). 곧이어 같은 테이블을 secret 키로 읽었다. 응답은 403이었고 오류 코드는 `42501`이었다(그림23). 이 읽기는 증거 실행기로 돌려 원문 파일로 남겼다.

![쓰기 연결로 읽기 권한을 회수한 대화 화면](../evidence/stage4-access/06-supabase-write-revoke.png)

그림22. 읽기 권한 회수의 SQL과 결과(`report/evidence/stage4-access/06-supabase-write-revoke.png`)

![권한을 회수한 뒤 403을 받은 대화 화면](../evidence/stage4-access/07-supabase-write-revoke-result-403.png)

그림23. 회수한 동안의 secret 키 읽기 결과(`report/evidence/stage4-access/07-supabase-write-revoke-result-403.png`)

그다음 권한을 되돌렸다. 되돌린 SQL은 권한 목록이 바꾸기 전 글자와 같은지도 함께 물었다. 결과는 `true`였다(그림24). secret 키 읽기는 다시 200이 됐고 행은 2개였다(그림25).

![권한을 되돌린 대화 화면](../evidence/stage4-access/08-supabase-write-grant.png)

그림24. 권한 되돌리기의 SQL과 결과(`report/evidence/stage4-access/08-supabase-write-grant.png`)

![권한을 되돌린 뒤 200을 받은 대화 화면](../evidence/stage4-access/09-supabase-write-grant-result-200.png)

그림25. 되돌린 뒤의 secret 키 읽기 결과(`report/evidence/stage4-access/09-supabase-write-grant-result-200.png`)

되돌린 뒤에는 앱 규칙 시험을 다시 돌렸다. DB 시험 57개가 통과했다. 배포 앱을 대상으로 한 화면 시험 12개도 통과했다. 출제자 계정의 대회 화면에서는 자료 글 88자가 오류 없이 보였다. 마지막으로 사용자가 쓰기 연결을 제거했다. 클로드는 MCP 목록에서 읽기 전용 `supabase`와 `playwright`만 남은 것을 확인했다.

**소결론**

Playwright MCP로는 배포 앱을 브라우저처럼 열어 화면의 값을 읽었다. Supabase MCP로는 테이블 6개의 RLS, 정책 수, 권한을 한 번에 조회했다. 권한 하나를 회수하자 서버의 읽기가 바로 막혔다. 되돌린 뒤의 권한 목록은 바꾸기 전과 같았다. 조회에는 읽기 전용 연결을 썼고, 변경에는 승인받은 때에만 쓰기 연결을 썼다.

---

**초안 메모(본문에 넣지 않음)**

- 그림17~25: 아래쪽의 사용량 표시줄과 입력 칸은 잘라 내도 된다. 위쪽의 세션 이름 「응시 기능 구현」은 남긴다.
- 캡처에는 시각이 보이지 않는다. 기록(`stage4-access/바꾼SQL과-결과-2026-12-11.txt`)의 캡처 시각은 그림21이 09:22, 그림17·18이 09:25이다. 그림22~25에 담긴 실행은 표17과 같은 15:25:27~15:25:38이다(실행 원문과 대화 기록의 도구 호출 시각).
- 이 폴더의 실행 원문 파일 이름에 있는 「고치기전」은 증거 실행기의 이름표이다. 고친 것이 있다는 뜻이 아니다. 같은 이름표가 되돌린 뒤의 실행에도 붙어 있다.
- 사용하지 않은 캡처: 02(첫 화면 이동), 05(응시 화면 호출의 아래쪽), 10(되돌린 뒤 시험). 10은 필요하면 5.3절 끝에 더한다.
- Playwright MCP 시험에 로그인해 있던 계정은 캡처와 기록에 없다. 확인 필요.
- 5.3절의 「MCP 목록에서 확인」은 15시 무렵의 기록이다. 2026년 12월 11일 17:51에 설정 파일을 다시 읽었을 때도 `supabase`(읽기 전용)와 `playwright`만 있었다.
