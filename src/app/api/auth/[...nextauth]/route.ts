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
  return sanitizeAuthHandlerResponse(
    result,
    resolvePublicOrigin(request.headers),
  );
}

export async function GET(request: NextRequest) {
  return wrap(handlers.GET, request);
}

export async function POST(request: NextRequest) {
  return wrap(handlers.POST, request);
}
