import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import {
  ensureDefaultLibrary,
  listOwnerLibraries,
} from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import {
  ensureDefaultScheme,
  listLibrarySchemes,
  listSchemeShelves,
} from "@/lib/schemes";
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
  const defaultScheme = await ensureDefaultScheme(
    defaultLibrary.LibraryID,
    session.user.id,
  );
  const schemes = await listLibrarySchemes(defaultLibrary.LibraryID);
  const shelfRows = await listSchemeShelves(defaultScheme.ShelfSchemeID);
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
        libraryID={defaultLibrary.LibraryID}
        name={defaultLibrary.Name}
        accessLevel={defaultLibrary.AccessLevel}
        isDefault={!!defaultLibrary.IsDefault}
        schemes={schemes.map((s) => ({
          ShelfSchemeID: s.ShelfSchemeID,
          Name: s.Name,
          SchemeKind: s.SchemeKind,
          IsDefault: !!s.IsDefault,
        }))}
        activeSchemeID={defaultScheme.ShelfSchemeID}
        shelves={shelfRows.map((s) => ({
          ShelfID: s.ShelfID,
          Name: s.Name,
        }))}
        messages={messages}
        ownerLabel={displayName || undefined}
      />
    </AppShell>
  );
}
