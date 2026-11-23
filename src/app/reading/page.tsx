import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import {
  ensureLibraryCatalog,
  listLibraryBooks,
  listReadingQueue,
} from "@/lib/books";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { ensureDefaultScheme, listLibrarySchemes } from "@/lib/schemes";
import { AppShell } from "@/components/layout/app-shell";
import { BookCatalog } from "@/components/library/book-catalog";
import { ReadingQueue } from "@/components/library/reading-queue";
import { redirect } from "next/navigation";

export default async function ReadingPage() {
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
      <section className="library-hero">
        <h1 className="library-hero__title">{messages.readingQueueTitle}</h1>
      </section>

      <div className="library-stage">
        <ReadingQueue
          key={`queue-${queue.map((q) => q.BookID).join(",")}`}
          libraryID={defaultLibrary.LibraryID}
          initialItems={queue}
          messages={messages}
        />
        <BookCatalog
          libraryID={defaultLibrary.LibraryID}
          initialItems={catalog}
          messages={messages}
        />
      </div>
    </AppShell>
  );
}
