import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@cairn-garden/sdk", "@cairn-garden/oauth"],
};

export default nextConfig;
