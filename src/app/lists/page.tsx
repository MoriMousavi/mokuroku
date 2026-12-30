import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import {
  ensureLibraryCatalog,
  listLibraryBooks,
  listPurchaseQueue,
  listReadingQueue,
} from "@/lib/books";
import { loadDefaultLibrarySurface } from "@/lib/home-library";
import { BookListsPanel } from "@/components/lists/book-lists-panel";
import { redirect } from "next/navigation";

export default async function ListsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  const messages = t("fa");
  const { defaultLibrary, defaultScheme, shelfRows } =
    await loadDefaultLibrarySurface(session.user.id);

  await ensureLibraryCatalog(
    defaultLibrary.LibraryID,
    session.user.id,
    defaultScheme.ShelfSchemeID,
    shelfRows.map((s) => s.ShelfID),
  );

  const [readingQueue, purchaseQueue, catalog] = await Promise.all([
    listReadingQueue(defaultLibrary.LibraryID),
    listPurchaseQueue(defaultLibrary.LibraryID),
    listLibraryBooks(defaultLibrary.LibraryID),
  ]);

  return (
    <>
      <section className="library-hero">
        <h1 className="library-hero__title">{messages.listTitle}</h1>
      </section>
      <BookListsPanel
        libraryID={defaultLibrary.LibraryID}
        readingQueue={readingQueue}
        purchaseQueue={purchaseQueue}
        catalog={catalog}
        messages={pickMessages(messages, "src/components/lists/book-lists-panel")}
      />
    </>
  );
}
