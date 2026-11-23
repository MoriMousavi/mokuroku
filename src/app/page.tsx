import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import {
  countBooksByShelfIDs,
  ensureLibraryCatalog,
  listLibraryBooks,
  listReadingQueue,
} from "@/lib/books";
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

  const [libraries, schemes] = await Promise.all([
    listOwnerLibraries(session.user.id),
    listLibrarySchemes(defaultLibrary.LibraryID),
  ]);

  let defaultScheme =
    schemes.find((s) => s.IsDefault) ?? schemes[0] ?? null;
  if (!defaultScheme) {
    defaultScheme = await ensureDefaultScheme(
      defaultLibrary.LibraryID,
      session.user.id,
    );
  }

  await ensureLibraryCatalog(
    defaultLibrary.LibraryID,
    session.user.id,
    defaultScheme.ShelfSchemeID,
  );

  const shelfRows = await listSchemeShelves(defaultScheme.ShelfSchemeID);
  const counts = await countBooksByShelfIDs(shelfRows.map((s) => s.ShelfID));
  const [queue, catalog] = await Promise.all([
    listReadingQueue(defaultLibrary.LibraryID),
    listLibraryBooks(defaultLibrary.LibraryID),
  ]);

  return (
    <AppShell
      libraries={libraries.map((lib) => ({
        LibraryID: lib.LibraryID,
        Name: lib.Name,
        IsDefault: !!lib.IsDefault,
        AccessLevel: lib.AccessLevel,
      }))}
      activeLibraryID={defaultLibrary.LibraryID}
      labels={appShellLabels(messages)}
    >
      <LibraryView
        libraryID={defaultLibrary.LibraryID}
        name={defaultLibrary.Name}
        accessLevel={defaultLibrary.AccessLevel}
        isDefault={!!defaultLibrary.IsDefault}
        schemes={(schemes.length ? schemes : [defaultScheme]).map((s) => ({
          ShelfSchemeID: s.ShelfSchemeID,
          Name: s.Name,
          SchemeKind: s.SchemeKind,
          IsDefault: !!s.IsDefault,
          GridColumns: s.GridColumns ?? 1,
          GridRows: s.GridRows ?? 0,
        }))}
        activeSchemeID={defaultScheme.ShelfSchemeID}
        shelves={shelfRows.map((s) => ({
          ShelfID: s.ShelfID,
          Name: s.Name,
          BookCount: counts[s.ShelfID] ?? 0,
        }))}
        queue={queue}
        catalog={catalog}
        messages={messages}
      />
    </AppShell>
  );
}
