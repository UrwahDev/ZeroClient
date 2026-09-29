import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  ...(process.env.NEXT_OUTPUT_MODE === "export" ? {
    output: "export" as const,
    images: { unoptimized: true },
  } : {}),
};

export default nextConfig;
