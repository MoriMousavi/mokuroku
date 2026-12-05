import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { encode } from "next-auth/jwt";
import { compare } from "bcryptjs";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { db } from "./db";
import { users } from "./db/schema";
import { clientIpFromHeaders } from "./client-ip";
import { takeToken } from "./rate-limit";

const credentialsSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(128),
});

const SHORT_SESSION_SECONDS = 60 * 60 * 12;
const USER_CHECK_TTL_MS = 60_000;
const activeUserSeen = new Map<string, number>();

/**
 * JWTs outlive database moves (e.g. Cursor Postgres → Neon). A token whose
 * user is missing or inactive here would otherwise browse an empty ghost library.
 */
async function isActiveUser(userID: string): Promise<boolean> {
  const seen = activeUserSeen.get(userID);
  if (seen && seen > Date.now()) return true;
  const row = await db
    .select({ IsActive: users.IsActive })
    .from(users)
    .where(sql`${users.UserID} = ${userID}`)
    .limit(1)
    .then((rows) => rows[0]);
  if (!row?.IsActive) {
    activeUserSeen.delete(userID);
    return false;
  }
  activeUserSeen.set(userID, Date.now() + USER_CHECK_TTL_MS);
  return true;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async jwt(params) {
      const token = authConfig.callbacks.jwt(params);
      if (!token || params.user) return token;
      if (!token.sub || !(await isActiveUser(token.sub))) return null;
      return token;
    },
  },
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
        const clientIp = request?.headers
          ? clientIpFromHeaders(request.headers)
          : "unknown";
        const windowMs = 15 * 60 * 1000;
        const byPair = await takeToken(
          `login:${clientIp}:${email}`,
          10,
          windowMs,
        );
        const byIp = await takeToken(`login:ip:${clientIp}`, 40, windowMs);
        const byEmail = await takeToken(`login:email:${email}`, 60, windowMs);
        if (!byPair.ok || !byIp.ok || !byEmail.ok) return null;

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
          role: row.Role || "user",
        };
      },
    }),
  ],
});
