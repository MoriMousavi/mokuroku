import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import {
  countActiveBooksInLibrary,
  ensureLibraryCatalog,
} from "@/lib/books";
import { listShelfBooksForLibrary } from "@/lib/placements";
import { getOwnedLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import {
  ensureDefaultScheme,
  listLibrarySchemes,
  listSchemeShelves,
} from "@/lib/schemes";
import { syncAutoSchemes } from "@/lib/auto-schemes";
import { AppShell } from "@/components/layout/app-shell";
import { LibraryView } from "@/components/library/library-view";
import { LibraryLoading } from "@/components/library/library-loading";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";

type PageProps = {
  params: Promise<{ libraryId: string }>;
};

export default async function LibraryPage({ params }: PageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const { libraryId } = await params;
  const messages = t("fa");

  const [library, libraries] = await Promise.all([
    getOwnedLibrary(session.user.id, libraryId),
    listOwnerLibraries(session.user.id),
  ]);

  if (!library) {
    notFound();
  }

  if (library.IsDefault) {
    redirect("/");
  }

  const schemes = await listLibrarySchemes(library.LibraryID);
  let defaultScheme =
    schemes.find((s) => s.IsDefault) ?? schemes[0] ?? null;
  if (!defaultScheme) {
    defaultScheme = await ensureDefaultScheme(
      library.LibraryID,
      session.user.id,
    );
  }

  // Don't block first paint on auto author/publisher shelf sync (mobile hosted).
  after(() => syncAutoSchemes(library.LibraryID, session.user.id));
  const allSchemes = schemes.length > 0 ? schemes : [defaultScheme];

  const shelfRows = await listSchemeShelves(defaultScheme.ShelfSchemeID);
  const shelfIDs = shelfRows.map((s) => s.ShelfID);
  const [, books, libraryBookCount] = await Promise.all([
    ensureLibraryCatalog(
      library.LibraryID,
      session.user.id,
      defaultScheme.ShelfSchemeID,
      shelfIDs,
    ),
    listShelfBooksForLibrary(library.LibraryID, shelfIDs),
    countActiveBooksInLibrary(library.LibraryID),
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
      activeLibraryID={library.LibraryID}
      labels={appShellLabels(messages)}
    >
      <Suspense fallback={<LibraryLoading label={messages.bookDetailLoading} />}>
      <LibraryView
        libraryID={library.LibraryID}
        name={library.Name}
        accessLevel={library.AccessLevel}
        isDefault={!!library.IsDefault}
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
