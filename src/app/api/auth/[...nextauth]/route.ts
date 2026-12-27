import type { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import {
  resolvePublicOrigin,
  sanitizeAuthHandlerResponse,
} from "@/lib/public-origin";

async function wrap(
  handler: (req: NextRequest) => Promise<Response>,
  request: NextRequest,
): Promise<Response> {
  const result = await handler(request);
  const response = await sanitizeAuthHandlerResponse(
    result,
    resolvePublicOrigin(request.headers),
  );
  if (
    request.method === "POST" &&
    request.nextUrl.pathname === "/api/auth/signout" &&
    response.ok
  ) {
    // Also clear privately cached browser responses, such as book covers.
    response.headers.set("Clear-Site-Data", '"cache"');
  }
  return response;
}

export async function GET(request: NextRequest) {
  return wrap(handlers.GET, request);
}

export async function POST(request: NextRequest) {
  return wrap(handlers.POST, request);
}
