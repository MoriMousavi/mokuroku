import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { isThemeKey } from "@/lib/themes";

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let theme: unknown;
  try {
    theme = ((await request.json()) as { theme?: unknown }).theme;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!isThemeKey(theme)) {
    return NextResponse.json({ error: "invalid_theme" }, { status: 400 });
  }
  await db
    .update(users)
    .set({
      ThemeKey: theme,
      ModifiedBy: session.user.id,
      ModifiedDateTime: new Date().toISOString(),
    })
    .where(eq(users.UserID, session.user.id));
  return NextResponse.json({ ok: true, theme });
}
