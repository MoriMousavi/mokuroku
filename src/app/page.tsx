import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import {
  ensureDefaultLibrary,
  listLibraryShelves,
  listOwnerLibraries,
} from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { LibraryView } from "@/components/library/library-view";
import { redirect } from "next/navigation";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const messages = t("fa");
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);
  const libraries = await listOwnerLibraries(session.user.id);
  const shelfRows = await listLibraryShelves(defaultLibrary.LibraryID);
  const displayName = session.user.name ?? session.user.email ?? "";

  return (
    <AppShell
      libraries={libraries.map((lib) => ({
        LibraryID: lib.LibraryID,
        Name: lib.Name,
        IsDefault: !!lib.IsDefault,
      }))}
      activeLibraryID={defaultLibrary.LibraryID}
      labels={appShellLabels(messages)}
    >
      <LibraryView
        name={defaultLibrary.Name}
        accessLevel={defaultLibrary.AccessLevel}
        isDefault={!!defaultLibrary.IsDefault}
        shelfNames={shelfRows.map((s) => s.Name)}
        messages={messages}
        ownerLabel={displayName || undefined}
      />
    </AppShell>
  );
}
