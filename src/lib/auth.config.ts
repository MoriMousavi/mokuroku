import type { NextAuthConfig } from "next-auth";
import { isDeploymentHost, resolvePublicOrigin } from "@/lib/public-origin";

/**
 * Edge-safe auth config (no DB / Node-only imports).
 * Used by middleware. Full Credentials authorize lives in auth.ts.
 */
export const authConfig = {
  // Allow phone / LAN / tunnel hosts (Auth.js derives URL from request Host).
  trustHost: true,
  // AUTH_SECRET is always required (set in .env.local / app secrets). No fallback.
  secret: process.env.AUTH_SECRET,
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
    redirect({ url, baseUrl }) {
      const base =
        baseUrl && !isDeploymentHost(new URL(baseUrl).host)
          ? baseUrl
          : resolvePublicOrigin(new Headers());
      if (url.startsWith("/")) return `${base}${url}`;
      try {
        const target = new URL(url);
        if (isDeploymentHost(target.host) || target.origin === new URL(base).origin) {
          const next = new URL(base);
          target.protocol = next.protocol;
          target.host = next.host;
          return target.toString();
        }
      } catch {
        /* fall through */
      }
      return base;
    },
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isLoggedIn = !!auth?.user;
      const mustChange = !!auth?.user?.mustChangePassword;
      const isLogin = pathname.startsWith("/login");
      const isSetPassword = pathname.startsWith("/set-password");
      const isAuthApi = pathname.startsWith("/api/auth");
      const origin = resolvePublicOrigin(request.headers);

      if (isAuthApi) return true;

      if (isLoggedIn && mustChange && !isSetPassword) {
        return Response.redirect(new URL("/set-password", origin));
      }

      if (isLoggedIn && !mustChange && isSetPassword) {
        return Response.redirect(new URL("/", origin));
      }

      if (isLogin) {
        if (isLoggedIn) {
          const dest = mustChange ? "/set-password" : "/";
          return Response.redirect(new URL(dest, origin));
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
