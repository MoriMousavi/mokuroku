/**
 * Hosted publishes set AUTH_URL to the deployment host (*.vercel.app).
 * That host is behind Vercel's own login wall, so a phone that follows it
 * gets "permission denied". Keep browsers on the public app host instead.
 */

const PUBLISHED_ORIGIN = "https://mokuroku.apps.grok.bot";

function firstHost(value: string | null): string {
  return value?.split(",")[0]?.trim() ?? "";
}

function hostnameOf(host: string): string {
  return host.split(":")[0]?.trim().toLowerCase() ?? "";
}

export function isDeploymentHost(host: string): boolean {
  const name = hostnameOf(host);
  return name.endsWith(".vercel.app") || name.endsWith(".vercel.sh");
}

function isLocalNetwork(host: string): boolean {
  const name = hostnameOf(host);
  if (name === "localhost" || name === "127.0.0.1") return true;
  const parts = name.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return false;
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  return a === 172 && b >= 16 && b <= 31;
}

/**
 * Auth.js trusts the Host header (needed behind the platform proxy), so in
 * production only known hosts may reach the auth endpoints: the published
 * app host, deployment hosts, local/LAN hosts, APP_PUBLIC_URL and any names
 * listed in ALLOWED_HOSTS (comma separated).
 */
export function isAllowedHost(host: string): boolean {
  const name = hostnameOf(host);
  if (!name) return false;
  if (isLocalNetwork(host) || isDeploymentHost(host)) return true;
  if (name === "mokuroku.apps.grok.bot" || name.endsWith(".apps.grok.bot")) {
    return true;
  }
  const extra = (process.env.ALLOWED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (extra.includes(name)) return true;
  const configured = process.env.APP_PUBLIC_URL?.trim();
  if (configured) {
    try {
      if (new URL(configured).hostname.toLowerCase() === name) return true;
    } catch {
      /* ignore malformed override */
    }
  }
  return false;
}

function hostHeader(headers: Headers, name: string): string {
  return firstHost(headers.get(name));
}

/**
 * Browser uploads send Origin for the public app host. Behind the publish
 * proxy the request Host is often the deployment host, so a raw Origin/Host
 * string compare rejects the owner's own upload.
 */
export function isTrustedAppOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  if (!isAllowedHost(originUrl.host)) return false;

  const headers = request.headers;
  const publicOrigin = resolvePublicOrigin(headers);
  try {
    if (originUrl.origin === new URL(publicOrigin).origin) return true;
  } catch {
    /* ignore malformed public origin */
  }

  const requestHosts = [
    hostHeader(headers, "host"),
    hostHeader(headers, "x-forwarded-host"),
    hostHeader(headers, "x-original-host"),
  ].filter(Boolean);
  if (requestHosts.includes(originUrl.host)) return true;

  const originName = hostnameOf(originUrl.host);
  const publishedName = hostnameOf(new URL(PUBLISHED_ORIGIN).host);
  if (
    originName === publishedName &&
    requestHosts.some((host) => isAllowedHost(host))
  ) {
    return true;
  }

  if (
    isLocalNetwork(originUrl.host) &&
    requestHosts.some((host) => isLocalNetwork(host))
  ) {
    return true;
  }

  return false;
}

export function hasUntrustedHost(headers: Headers): boolean {
  const hosts = [
    firstHost(headers.get("host")),
    firstHost(headers.get("x-forwarded-host")),
  ].filter(Boolean);
  return hosts.length > 0 && !hosts.some((h) => isAllowedHost(h));
}

function defaultProto(host: string): string {
  return isLocalNetwork(host) ? "http" : "https";
}

export function resolvePublicOrigin(headers: Headers): string {
  const host = firstHost(headers.get("host"));
  if (host && !isDeploymentHost(host)) {
    const proto = firstHost(headers.get("x-forwarded-proto")) || defaultProto(host);
    return `${proto}://${host}`;
  }

  const forwarded = firstHost(
    headers.get("x-forwarded-host") ?? headers.get("x-original-host"),
  );
  const forwardedName = hostnameOf(forwarded);
  if (forwarded && forwardedName.endsWith(".apps.grok.bot")) {
    return `https://${forwarded}`;
  }

  const configured = process.env.APP_PUBLIC_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      /* ignore malformed override */
    }
  }

  return PUBLISHED_ORIGIN;
}

/** Rewrite a deployment-host URL onto the public origin, including callbackUrl. */
export function rewriteInternalUrl(value: string, publicOrigin: string): string {
  const pub = new URL(publicOrigin);
  const url = new URL(value, publicOrigin);
  if (isDeploymentHost(url.host)) {
    url.protocol = pub.protocol;
    url.host = pub.host;
  }
  const callback = url.searchParams.get("callbackUrl");
  if (callback) {
    const cb = new URL(callback, publicOrigin);
    if (isDeploymentHost(cb.host)) {
      cb.protocol = pub.protocol;
      cb.host = pub.host;
    }
    url.searchParams.set(
      "callbackUrl",
      cb.origin === pub.origin ? `${cb.pathname}${cb.search}` : cb.toString(),
    );
  }
  return url.toString();
}

export function rewriteCallbackCookie(cookie: string, publicOrigin: string): string {
  const eq = cookie.indexOf("=");
  if (eq < 0) return cookie;
  const name = cookie.slice(0, eq);
  if (!name.includes("callback-url")) return cookie;
  const semi = cookie.indexOf(";", eq);
  const valueEnd = semi === -1 ? cookie.length : semi;
  const raw = cookie.slice(eq + 1, valueEnd);
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const rewritten = rewriteInternalUrl(decoded, publicOrigin);
  if (rewritten === decoded) return cookie;
  return `${cookie.slice(0, eq + 1)}${encodeURIComponent(rewritten)}${cookie.slice(valueEnd)}`;
}

/** Rewrite any *.vercel.app / *.vercel.sh absolute URLs onto the public app origin. */
export function rewriteDeploymentHostsInText(
  text: string,
  publicOrigin: string,
): string {
  if (!text.includes("vercel.")) return text;
  const pub = new URL(publicOrigin);
  return text.replace(
    /https?:\/\/[a-z0-9.-]+\.vercel\.(?:app|sh)(?::\d+)?/gi,
    (match) => {
      try {
        const url = new URL(match);
        url.protocol = pub.protocol;
        url.host = pub.host;
        return url.origin;
      } catch {
        return match;
      }
    },
  );
}

/** Session cookies must die with the browser visit; idle is enforced separately. */
export function asBrowserSessionCookie(cookie: string): string {
  const name = cookie.split("=", 1)[0] ?? "";
  if (!name.includes("session-token")) return cookie;
  if (
    /(?:^|;)\s*Max-Age=0(?:;|$)/i.test(cookie) ||
    /(?:^|;)\s*Expires=Thu, 01 Jan 1970/i.test(cookie)
  ) {
    return cookie;
  }
  return cookie
    .replace(/;\s*Expires=[^;]*/gi, "")
    .replace(/;\s*Max-Age=[^;]*/gi, "");
}

/** Middleware-safe: rewrite Location + auth cookies only (sync). */
export function sanitizeAuthResponse(result: Response, publicOrigin: string): Response {
  const headers = new Headers(result.headers);
  const location = headers.get("location");
  if (location) headers.set("location", rewriteInternalUrl(location, publicOrigin));
  const cookies =
    typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
  if (cookies.length > 0) {
    headers.delete("set-cookie");
    for (const cookie of cookies) {
      headers.append(
        "set-cookie",
        asBrowserSessionCookie(rewriteCallbackCookie(cookie, publicOrigin)),
      );
    }
  }
  return new Response(result.body, {
    status: result.status,
    statusText: result.statusText,
    headers,
  });
}

/**
 * Route-handler wrapper: also rewrite Auth.js JSON bodies that embed AUTH_URL
 * (*.vercel.app), so /api/auth/providers never sends clients to a locked host.
 */
export async function sanitizeAuthHandlerResponse(
  result: Response,
  publicOrigin: string,
): Promise<Response> {
  const headers = new Headers(result.headers);
  const location = headers.get("location");
  if (location) headers.set("location", rewriteInternalUrl(location, publicOrigin));
  const cookies =
    typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
  if (cookies.length > 0) {
    headers.delete("set-cookie");
    for (const cookie of cookies) {
      headers.append(
        "set-cookie",
        asBrowserSessionCookie(rewriteCallbackCookie(cookie, publicOrigin)),
      );
    }
  }

  const contentType = headers.get("content-type") ?? "";
  const rewriteBody =
    contentType.includes("application/json") ||
    contentType.includes("text/plain") ||
    contentType.includes("text/html");

  if (!rewriteBody) {
    return new Response(result.body, {
      status: result.status,
      statusText: result.statusText,
      headers,
    });
  }

  const text = await result.text();
  const next = rewriteDeploymentHostsInText(text, publicOrigin);
  if (next !== text) headers.delete("content-length");
  return new Response(next, {
    status: result.status,
    statusText: result.statusText,
    headers,
  });
}
