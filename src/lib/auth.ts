import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { encode } from "next-auth/jwt";
import { compare } from "bcryptjs";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { db } from "./db";
import { users } from "./db/schema";
import { takeToken } from "./rate-limit";

const credentialsSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(128),
});

const SHORT_SESSION_SECONDS = 60 * 60 * 12;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  jwt: {
    async encode(params) {
      const ttl =
        params.token?.remember === false
          ? SHORT_SESSION_SECONDS
          : params.maxAge;
      return encode({ ...params, maxAge: ttl });
    },
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        remember: { label: "Remember", type: "text" },
      },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse({
          email: String(raw?.email ?? "").trim().toLowerCase(),
          password: raw?.password,
        });
        if (!parsed.success) return null;

        const email = parsed.data.email.trim().toLowerCase();
        const forwarded = request?.headers?.get("x-forwarded-for") ?? "";
        const clientIp = forwarded.split(",")[0]?.trim() || "unknown";
        const windowMs = 15 * 60 * 1000;
        if (
          !takeToken(`login:${clientIp}`, 40, windowMs).ok ||
          !takeToken(`login:${clientIp}:${email}`, 10, windowMs).ok
        ) {
          return null;
        }

        const row = await db
          .select()
          .from(users)
          .where(sql`lower(${users.Email}) = ${email}`)
          .limit(1)
          .then((rows) => rows[0]);

        if (!row || !row.IsActive) return null;

        if (row.MustChangePassword && row.TempPasswordExpiresAt) {
          const expires = Date.parse(row.TempPasswordExpiresAt);
          if (!Number.isNaN(expires) && expires < Date.now()) {
            return null;
          }
        }

        const ok = await compare(parsed.data.password, row.PasswordHash);
        if (!ok) return null;

        return {
          id: row.UserID,
          email: row.Email,
          name: row.DisplayName,
          mustChangePassword: !!row.MustChangePassword,
          remember: String(raw?.remember ?? "true") !== "false",
        };
      },
    }),
  ],
});
