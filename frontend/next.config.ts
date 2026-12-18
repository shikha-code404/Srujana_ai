import type { NextConfig } from "next";

const target = process.env.NEXT_PUBLIC_BUILD_TARGET === "mobile" ? "mobile" : "web";

if (target === "mobile" && !/^https?:\/\//.test(process.env.NEXT_PUBLIC_API_URL ?? "")) {
  throw new Error(
    "The mobile build needs NEXT_PUBLIC_API_URL, e.g. https://evconnect-api.onrender.com",
  );
}

// Files ending in .web.ts / .web.tsx (the cookie route handlers, proxy.ts and the dynamic
// station route) are only part of the web build. The mobile build is a static export
// bundled into the Capacitor app, so it has no server.
const standard = ["tsx", "ts", "jsx", "js"];

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_SANDBOX: String(target === "web" && process.env.SANDBOX_ENABLED === "true"),
    NEXT_PUBLIC_EXHIBITION: String(process.env.EXHIBITION_MODE === "true"),
    NEXT_PUBLIC_IDLE: process.env.SANDBOX_SESSION_TIMEOUT_MINUTES || "30",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  pageExtensions: target === "web" ? ["web.tsx", "web.ts", ...standard] : standard,
  ...(target === "mobile" && {
    output: "export",
    trailingSlash: true,
    images: { unoptimized: true },
  }),
};

export default nextConfig;
