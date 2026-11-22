import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { db } from "./db";
import { users } from "./db/schema";

const credentialsSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(128),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse({
          email: raw?.email,
          password: raw?.password,
        });
        if (!parsed.success) return null;

        const email = parsed.data.email.trim().toLowerCase();
        const row = await db
          .select()
          .from(users)
          .where(eq(users.Email, email))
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
        };
      },
    }),
  ],
});
