import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import {
  countActiveBooksInLibrary,
  ensureLibraryCatalog,
} from "@/lib/books";
import { listShelfBooksForLibrary } from "@/lib/placements";
import { loadDefaultLibrarySurface } from "@/lib/home-library";
import { appShellLabels } from "@/lib/nav";
import { syncAutoSchemes } from "@/lib/auto-schemes";
import { AppShell } from "@/components/layout/app-shell";
import { LibraryView } from "@/components/library/library-view";
import { LibraryLoading } from "@/components/library/library-loading";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const messages = t("fa");
  const { defaultLibrary, libraries, schemes, defaultScheme, shelfRows } =
    await loadDefaultLibrarySurface(session.user.id);

  // Don't block first paint on auto author/publisher shelf sync (mobile hosted).
  after(() => syncAutoSchemes(defaultLibrary.LibraryID, session.user.id));
  const allSchemes = schemes.length > 0 ? schemes : [defaultScheme];

  const shelfIDs = shelfRows.map((s) => s.ShelfID);
  // Catalog probe + shelf books + count in parallel (no second shelves fetch).
  const [, books, libraryBookCount] = await Promise.all([
    ensureLibraryCatalog(
      defaultLibrary.LibraryID,
      session.user.id,
      defaultScheme.ShelfSchemeID,
      shelfIDs,
    ),
    listShelfBooksForLibrary(defaultLibrary.LibraryID, shelfIDs),
    countActiveBooksInLibrary(defaultLibrary.LibraryID),
  ]);
  const counts: Record<string, number> = {};
  for (const id of shelfIDs) counts[id] = 0;
  for (const book of books) {
    if (book.ShelfID && counts[book.ShelfID] !== undefined) {
      counts[book.ShelfID]! += 1;
    }
  }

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
      <Suspense fallback={<LibraryLoading label={messages.bookDetailLoading} />}>
      <LibraryView
        libraryID={defaultLibrary.LibraryID}
        name={defaultLibrary.Name}
        accessLevel={defaultLibrary.AccessLevel}
        isDefault={!!defaultLibrary.IsDefault}
        schemes={(allSchemes.length ? allSchemes : [defaultScheme]).map((s) => ({
          ShelfSchemeID: s.ShelfSchemeID,
          Name: s.Name,
          SchemeKind: s.SchemeKind,
          IsDefault: !!s.IsDefault,
          GridColumns: s.GridColumns ?? 1,
          GridRows: s.GridRows ?? 0,
          UseCoverImageOnSpine: s.UseCoverImageOnSpine ?? true,
        }))}
        activeSchemeID={defaultScheme.ShelfSchemeID}
        shelves={shelfRows.map((s) => ({
          ShelfID: s.ShelfID,
          Name: s.Name,
          BookCount: counts[s.ShelfID] ?? 0,
          ViewMode: s.ViewMode ?? "spine",
        }))}
        books={books}
        libraryBookCount={libraryBookCount}
        ownerLibraries={libraries.map((lib) => ({
          LibraryID: lib.LibraryID,
          Name: lib.Name,
        }))}
        messages={pickMessages(messages, "src/components/library/library-view")}
      />
      </Suspense>
    </AppShell>
  );
}
