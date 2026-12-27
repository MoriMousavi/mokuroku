import type { NextConfig } from "next";
import { createRequire } from "node:module";
import path from "node:path";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg", "@electric-sql/pglite", "exceljs"],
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
