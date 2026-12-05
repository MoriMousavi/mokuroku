import type { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";
import {
  hasUntrustedHost,
  resolvePublicOrigin,
  sanitizeAuthResponse,
} from "@/lib/public-origin";

// Runtime accepts a Request (see next-auth handleAuth). The published types omit that overload.
const auth = NextAuth(authConfig).auth as unknown as (
  request: NextRequest,
) => Promise<Response>;

export default async function middleware(request: NextRequest) {
  if (
    process.env.NODE_ENV === "production" &&
    hasUntrustedHost(request.headers)
  ) {
    return new Response("Invalid host", { status: 421 });
  }
  const result = await auth(request);
  return sanitizeAuthResponse(result, resolvePublicOrigin(request.headers));
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
