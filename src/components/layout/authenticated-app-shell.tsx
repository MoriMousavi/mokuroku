import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { ensureDefaultLibraryWithList } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { redirect } from "next/navigation";

export async function AuthenticatedAppShell({
  activeLibraryID,
  libraries,
  children,
}: {
  activeLibraryID?: string;
  libraries?: Array<{
    LibraryID: string;
    Name: string;
    IsDefault: boolean | null;
    AccessLevel?: string | null;
  }>;
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  const surface =
    libraries ??
    (await ensureDefaultLibraryWithList(session.user.id)).libraries;
  const resolvedActiveLibraryID =
    activeLibraryID ??
    surface.find((lib) => lib.IsDefault)?.LibraryID ??
    surface[0]?.LibraryID;

  const messages = t("fa");
  return (
    <AppShell
      libraries={surface.map((lib) => ({
        LibraryID: lib.LibraryID,
        Name: lib.Name,
        IsDefault: !!lib.IsDefault,
        AccessLevel: lib.AccessLevel ?? undefined,
      }))}
      activeLibraryID={resolvedActiveLibraryID}
      labels={appShellLabels(messages)}
    >
      {children}
    </AppShell>
  );
}
