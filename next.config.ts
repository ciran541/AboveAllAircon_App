import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    // Set by Vercel on every deploy. Empty elsewhere, which turns the "app was
    // updated" notice off (see components/UpdateNotice.tsx).
    BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "",
  },
};

export default nextConfig;
