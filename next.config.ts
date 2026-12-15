import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Cloudflare Workers 上不做伺服器端圖片最佳化；大頭照上傳時已在瀏覽器縮成 512px WebP
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "avatar.vercel.sh", pathname: "/**" },
      { protocol: "https", hostname: "lh3.googleusercontent.com", pathname: "/**" },
      { protocol: "https", hostname: "*.r2.dev", pathname: "/**" },
    ],
  },
  // 只打包用到的 icon，減少 client bundle
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
};

export default nextConfig;

// 讓 `next dev` 也能用 getCloudflareContext()（讀取 wrangler.jsonc 的 bindings）
initOpenNextCloudflareForDev();
