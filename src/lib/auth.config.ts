import type { NextAuthConfig } from "next-auth";
import { SERVER_IDLE_LIMIT_MS } from "@/lib/idle";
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
    // Cookie lifetime is rewritten to a browser-session cookie. JWT expiry
    // still rolls forward while the user is active, and idle checks end it.
    maxAge: Math.ceil(SERVER_IDLE_LIMIT_MS / 1000),
    // Session reads should not rewrite the cookie every minute; activity pings
    // refresh lastActive, and a sign-out must not race a background refresh.
    updateAge: Math.ceil(SERVER_IDLE_LIMIT_MS / 1000),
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

      // The login page re-checks the session against the database and redirects
      // valid users itself; redirecting here would loop on tokens whose user is gone.
      if (isLogin) return true;

      if (isLoggedIn && mustChange && !isSetPassword) {
        return Response.redirect(new URL("/set-password", origin));
      }

      if (isLoggedIn && !mustChange && isSetPassword) {
        return Response.redirect(new URL("/", origin));
      }

      if (isSetPassword) {
        return isLoggedIn;
      }

      return isLoggedIn;
    },
    jwt({ token, user, trigger, session }) {
      const now = Date.now();
      if (user) {
        token.sub = user.id;
        token.name = user.name;
        token.email = user.email;
        token.mustChangePassword = !!user.mustChangePassword;
        token.remember = user.remember !== false;
        token.role = user.role || "user";
        token.lastActive = now;
        return token;
      }
      // Idle backstop: the client pings via update() on real interaction.
      // Background session reads never refresh lastActive.
      // Remember-me no longer keeps a session past the idle limit.
      if (typeof token.lastActive !== "number") {
        token.lastActive = now;
      } else if (now - token.lastActive > SERVER_IDLE_LIMIT_MS) {
        return null;
      }
      if (trigger === "update" && session && typeof session === "object") {
        const patch = session as {
          mustChangePassword?: boolean;
          activity?: boolean;
        };
        if (typeof patch.mustChangePassword === "boolean") {
          token.mustChangePassword = patch.mustChangePassword;
          token.lastActive = now;
        }
        if (patch.activity === true) token.lastActive = now;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.name = token.name ?? "";
        session.user.email = token.email ?? "";
        session.user.mustChangePassword = !!token.mustChangePassword;
        session.user.remember = token.remember === true;
        session.user.role = token.role || "user";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
