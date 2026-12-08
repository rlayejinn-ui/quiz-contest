// H-10 브라우저로 내려가는 비밀 값 검사(TEST-PLAN 7절). 값은 출력하지 않고 일치 여부만 남긴다.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { 앱주소, 앱출처, 저장소루트 } from "./env";
import { expect, test } from "./fixtures";

const 허용하는공개변수 = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA",
];

// 로그아웃 상태에서 열 수 있는 화면. 없는 주소는 not-found 화면의 파일까지 보려는 것이다.
const 화면들 = ["/", "/login", "/profile/setup", "/auth/callback", "/h10-없는-주소"];

const 정적파일모양 =
  /(?:\/_next\/)?static\/[A-Za-z0-9_\-./~]+?\.(?:js|css|json|map|woff2?|ttf|png|jpe?g|svg|ico|webp)(?![A-Za-z0-9])/g;

// 글 안에서 찾은 문제의 이름만 돌려준다.
function 비밀검사(글: string): string[] {
  const 발견: string[] = [];
  for (const 이름 of ["SUPABASE_SECRET_KEY", "OPENROUTER_API_KEY"]) {
    const 값 = process.env[이름];
    if (값 && 글.includes(값)) 발견.push(`${이름}의 값`);
  }
  if (/sb_secret_[A-Za-z0-9_-]{10,}/.test(글)) 발견.push("sb_secret_ 모양의 키");
  if (/sk-or-[A-Za-z0-9_-]{10,}/.test(글)) 발견.push("sk-or- 모양의 키");
  for (const 토큰 of 글.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []) {
    try {
      const 내용 = JSON.parse(Buffer.from(토큰.split(".")[1], "base64url").toString("utf8"));
      if (내용.role === "service_role") 발견.push("role이 service_role인 JWT");
    } catch {
      // JWT가 아닌 글자열
    }
  }
  // 서버 코드가 번들에 섞였다는 표시
  if (글.includes("SUPABASE_SECRET_KEY")) 발견.push("서버 코드의 표시(SUPABASE_SECRET_KEY라는 이름)");
  if (글.includes("qz_create_profile")) 발견.push("서버 코드의 표시(qz_create_profile)");
  return 발견;
}

function 파일들검사(파일들: Map<string, string>) {
  const 비밀값 = process.env.SUPABASE_SECRET_KEY;
  const 공개키 = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  expect(Boolean(비밀값), "SUPABASE_SECRET_KEY 값이 있어야 비교할 수 있다").toBe(true);
  expect(Boolean(공개키), "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY 값이 있어야 대조군을 확인할 수 있다").toBe(true);
  console.log(
    `값 비교: SUPABASE_SECRET_KEY 함, OPENROUTER_API_KEY ${process.env.OPENROUTER_API_KEY ? "함" : "못 함(값이 비어 있음)"}`,
  );

  const 문제: string[] = [];
  const 변수이름 = new Set<string>();
  let 공개키가있는파일 = 0;
  let 접두사만있는파일 = 0;
  for (const [이름, 글] of 파일들) {
    for (const 항목 of 비밀검사(글)) 문제.push(`${이름}: ${항목}`);
    for (const 변수 of 글.match(/NEXT_PUBLIC_[A-Z0-9_]+/g) ?? []) 변수이름.add(변수);
    if (글.includes(공개키!)) 공개키가있는파일 += 1;
    if (/sb_secret_|sk-or-/.test(글)) 접두사만있는파일 += 1;
  }
  console.log(`대조군: publishable 키 값이 있는 파일 ${공개키가있는파일}개`);
  console.log(`접두사 글자(sb_secret_ 또는 sk-or-)가 있는 파일 ${접두사만있는파일}개(키 모양은 아래 문제 목록에서 따로 본다)`);
  console.log(`NEXT_PUBLIC_ 이름: ${[...변수이름].join(", ") || "없음"}`);
  console.log(`문제: ${문제.join(" / ") || "없음"}`);

  expect(공개키가있는파일, "대조군: 번들에서 publishable 키 값이 찾아져야 검색이 동작한 것이다").toBeGreaterThan(0);
  expect(문제).toEqual([]);
  expect([...변수이름].filter((이름) => !허용하는공개변수.includes(이름))).toEqual([]);
}

test("H-10 검색 함수가 가짜 키 모양과 service_role JWT를 잡는다", () => {
  // 저장소 비밀 값 검사에 걸리지 않게 실행할 때 조립한다. 실제 키가 아니다.
  const 조립 = (값: object) => Buffer.from(JSON.stringify(값)).toString("base64url");
  expect(비밀검사(["sb", "secret", "x".repeat(20)].join("_"))).toContain("sb_secret_ 모양의 키");
  expect(비밀검사(["sk", "or", "y".repeat(20)].join("-"))).toContain("sk-or- 모양의 키");
  expect(비밀검사(`${조립({ alg: "HS256" })}.${조립({ role: "service_role" })}.sig`)).toContain(
    "role이 service_role인 JWT",
  );
  expect(비밀검사('a.startsWith("sb_secret_")')).toEqual([]);
});

test("H-10 배포 앱의 HTML과 정적 파일에 비밀 값이 없다", async ({ page, request }) => {
  const 파일들 = new Map<string, string>();
  const 받을것 = new Set<string>();
  const 참조찾기 = (글: string) => {
    for (const 경로 of 글.match(정적파일모양) ?? []) 받을것.add(경로.startsWith("/_next/") ? 경로 : `/_next/${경로}`);
  };

  for (const 화면 of 화면들) {
    const 응답 = await request.get(화면);
    const 글 = await 응답.text();
    파일들.set(`화면 ${화면}`, 글);
    참조찾기(글);
  }

  // 브라우저가 실제로 받은 파일도 더한다.
  page.on("response", (응답) => {
    const 주소 = new URL(응답.url());
    if (주소.origin === 앱출처 && 주소.pathname.startsWith("/_next/static/")) 받을것.add(주소.pathname);
  });
  for (const 화면 of ["/", "/login"]) await page.goto(화면, { waitUntil: "networkidle" });

  // 파일 안의 참조를 따라가며 모두 받는다(Set은 순회 중에 더한 것도 순회한다).
  const 못받음: string[] = [];
  for (const 경로 of 받을것) {
    const 응답 = await request.get(경로);
    if (!응답.ok()) {
      못받음.push(`${경로} (${응답.status()})`);
      continue;
    }
    const 글 = await 응답.text();
    파일들.set(경로, 글);
    if (/\.(js|css|json)$/.test(경로)) 참조찾기(글);
  }

  let 소스맵 = 0;
  for (const 경로 of [...파일들.keys()].filter((이름) => /\.(js|css)$/.test(이름))) {
    const 응답 = await request.get(`${경로}.map`);
    if (!응답.ok()) continue;
    소스맵 += 1;
    파일들.set(`${경로}.map`, await 응답.text());
  }

  const 종류 = (끝: string) => [...파일들.keys()].filter((이름) => 이름.endsWith(끝)).length;
  console.log(`대상: ${앱주소} — 화면 ${화면들.length}개, 정적 파일 ${파일들.size - 화면들.length}개(js ${종류(".js")}, css ${종류(".css")})`);
  console.log(`소스맵(.map)을 받을 수 있는 파일: ${소스맵}개`);
  console.log(`참조는 있으나 받지 못한 것: ${못받음.join(", ") || "없음"}`);
  expect(종류(".js"), "자바스크립트 파일을 받아야 검사한 것이다").toBeGreaterThan(0);
  파일들검사(파일들);
});

test("H-10 보충: 로컬 빌드의 정적 파일 전체에 비밀 값이 없다", () => {
  const 폴더 = join(저장소루트, ".next", "static");
  test.skip(!existsSync(폴더), "로컬 빌드가 없다(npm run build 뒤에 돌린다)");
  const 파일들 = new Map<string, string>();
  for (const 이름 of readdirSync(폴더, { recursive: true, encoding: "utf8" })) {
    const 경로 = join(폴더, 이름);
    if (statSync(경로).isFile()) 파일들.set(relative(저장소루트, 경로), readFileSync(경로, "utf8"));
  }
  const 가짜빌드 = [...파일들.values()].some((글) => 글.includes("127.0.0.1:54399"));
  test.skip(가짜빌드, "가짜 Supabase 시험용 빌드다(npm run build를 다시 한 뒤에 돌린다)");
  console.log(`로컬 빌드의 정적 파일 ${파일들.size}개(.map ${[...파일들.keys()].filter((이름) => 이름.endsWith(".map")).length}개)`);
  파일들검사(파일들);
});

test("H-10 src의 NEXT_PUBLIC_ 이름이 허용 목록뿐이다", () => {
  const 이름들 = new Set(
    execFileSync("git", ["grep", "-ohE", "NEXT_PUBLIC_[A-Z0-9_]+", "--", "src"], { cwd: 저장소루트, encoding: "utf8" })
      .split(/\r?\n/)
      .filter(Boolean),
  );
  console.log(`src의 NEXT_PUBLIC_ 이름: ${[...이름들].join(", ")}`);
  expect([...이름들].filter((이름) => !허용하는공개변수.includes(이름))).toEqual([]);
});
