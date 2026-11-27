import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import {
  ensureLibraryCatalog,
  listLibraryBooks,
  listPurchaseQueue,
  listReadingQueue,
} from "@/lib/books";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { ensureDefaultScheme, listLibrarySchemes } from "@/lib/schemes";
import { AppShell } from "@/components/layout/app-shell";
import { BookListsPanel } from "@/components/lists/book-lists-panel";
import { redirect } from "next/navigation";

export default async function ListsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  const messages = t("fa");
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);
  const libraries = await listOwnerLibraries(session.user.id);

  const schemes = await listLibrarySchemes(defaultLibrary.LibraryID);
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

  const [readingQueue, purchaseQueue, catalog] = await Promise.all([
    listReadingQueue(defaultLibrary.LibraryID),
    listPurchaseQueue(defaultLibrary.LibraryID),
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
      <section className="library-hero">
        <h1 className="library-hero__title">{messages.listTitle}</h1>
        {messages.listSubtitle ? (
          <p className="library-hero__meta">{messages.listSubtitle}</p>
        ) : null}
      </section>
      <BookListsPanel
        libraryID={defaultLibrary.LibraryID}
        readingQueue={readingQueue}
        purchaseQueue={purchaseQueue}
        catalog={catalog}
        initialShowAll={view === "books"}
        messages={messages}
      />
    </AppShell>
  );
}
