import type { NextConfig } from "next";
import { createRequire } from "node:module";
import path from "node:path";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg", "@electric-sql/pglite", "exceljs"],
  async headers() {
    const publicCache = [
      {
        key: "Cache-Control",
        value: "public, max-age=604800, stale-while-revalidate=86400",
      },
    ];
    return [
      ...[
        "/brand/:path*",
        "/icons/:path*",
        "/badges/:path*",
        "/flags/:path*",
        "/favicon.ico",
        "/apple-icon.png",
      ].map((source) => ({ source, headers: publicCache })),
      {
        source: "/fonts/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (
    phase === "phase-development-server" ||
    phase === "phase-production-build"
  ) {
    const requireFromRoot = createRequire(path.join(process.cwd(), "package.json"));
    const generator = requireFromRoot("./scripts/generate-i18n.cjs") as {
      generate: (options?: { quiet?: boolean }) => unknown;
      watch: () => void;
    };
    generator.generate({ quiet: true });
    if (phase === "phase-development-server") generator.watch();
  }
  return nextConfig;
}
