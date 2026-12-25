import { existsSync } from "node:fs";
import type { NextConfig } from "next";

// The keys stand in the top folder. On Vercel this file does not exist.
if (existsSync("../.env")) process.loadEnvFile("../.env");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
