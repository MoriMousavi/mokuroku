import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe auth config (no DB / Node-only imports).
 * Used by middleware. Full Credentials authorize lives in auth.ts.
 */
export const authConfig = {
  // Allow phone / LAN / tunnel hosts (Auth.js derives URL from request Host).
  trustHost: true,
  // AUTH_SECRET is required on hosted. Local-only fallback without remote DB.
  secret:
    process.env.AUTH_SECRET ||
    (!(
      process.env.MOKUROKU_DATABASE_URL?.trim() ||
      process.env.DATABASE_URL?.trim()
    ) &&
    process.env.NODE_ENV !== "production"
      ? "mokuroku-local-dev-only"
      : undefined),
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 90,
    updateAge: 60 * 60 * 24,
  },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isLoggedIn = !!auth?.user;
      const mustChange = !!auth?.user?.mustChangePassword;
      const isLogin = pathname.startsWith("/login");
      const isSetPassword = pathname.startsWith("/set-password");
      const isAuthApi = pathname.startsWith("/api/auth");

      if (isAuthApi) return true;

      if (isLoggedIn && mustChange && !isSetPassword) {
        return Response.redirect(new URL("/set-password", request.nextUrl));
      }

      if (isLoggedIn && !mustChange && isSetPassword) {
        return Response.redirect(new URL("/", request.nextUrl));
      }

      if (isLogin) {
        if (isLoggedIn) {
          const dest = mustChange ? "/set-password" : "/";
          return Response.redirect(new URL(dest, request.nextUrl));
        }
        return true;
      }

      if (isSetPassword) {
        return isLoggedIn;
      }

      return isLoggedIn;
    },
    jwt({ token, user, trigger, session }) {
      if (user) {
        token.sub = user.id;
        token.name = user.name;
        token.email = user.email;
        token.mustChangePassword = !!user.mustChangePassword;
        token.remember = user.remember !== false;
      }
      if (trigger === "update" && session && typeof session === "object") {
        const patch = session as { mustChangePassword?: boolean };
        if (typeof patch.mustChangePassword === "boolean") {
          token.mustChangePassword = patch.mustChangePassword;
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.name = token.name ?? "";
        session.user.email = token.email ?? "";
        session.user.mustChangePassword = !!token.mustChangePassword;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
