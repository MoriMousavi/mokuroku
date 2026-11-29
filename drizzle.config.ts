import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.MOKUROKU_DATABASE_URL?.trim() ||
      process.env.DATABASE_URL?.trim() ||
      "",
  },
});
