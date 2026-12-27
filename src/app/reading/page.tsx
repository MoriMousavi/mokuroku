import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import {
  ensureLibraryCatalog,
  listPurchaseQueue,
  listReadingQueue,
} from "@/lib/books";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { ensureDefaultScheme, listLibrarySchemes } from "@/lib/schemes";
import { AppShell } from "@/components/layout/app-shell";
import { QueueBoard } from "@/components/library/queue-board";
import { redirect } from "next/navigation";

export default async function ReadingPage({
  searchParams,
}: {
  searchParams: Promise<{ queue?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const params = await searchParams;
  const kind = params.queue === "purchase" ? "purchase" : "reading";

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

  const items =
    kind === "purchase"
      ? await listPurchaseQueue(defaultLibrary.LibraryID)
      : await listReadingQueue(defaultLibrary.LibraryID);

  const title =
    kind === "purchase"
      ? messages.purchaseQueueTitle
      : messages.readingQueueTitle;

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
        <h1 className="library-hero__title">{title}</h1>
      </section>

      <div className="library-stage">
        <QueueBoard
          key={`${kind}-${items.map((q) => q.BookID).join(",")}`}
          libraryID={defaultLibrary.LibraryID}
          kind={kind}
          initialItems={items}
          messages={pickMessages(messages, "src/components/library/queue-board")}
        />
      </div>
    </AppShell>
  );
}
