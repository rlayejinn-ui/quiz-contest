import type { NextConfig } from "next";

// 캐시 컴포넌트(cacheComponents)는 쓰지 않는다. 이 앱의 화면은 사용자마다 다르고
// 시각에 따라 바뀌므로 모두 요청마다 그린다(DESIGN 14장).
const 보안헤더 = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: 보안헤더 }];
  },
};

export default nextConfig;
