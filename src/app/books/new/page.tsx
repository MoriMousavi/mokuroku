import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import {
  ensureLibraryCatalog,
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
import { AddBookForm } from "@/components/library/add-book-form";
import { AppShell } from "@/components/layout/app-shell";
import { redirect } from "next/navigation";

export default async function NewBookPage() {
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

  const shelves = await listSchemeShelves(defaultScheme.ShelfSchemeID);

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
        <h1 className="library-hero__title">{messages.addBookTitle}</h1>
        <p className="library-hero__meta">{messages.addBookSubtitle}</p>
      </section>

      <AddBookForm
        libraryID={defaultLibrary.LibraryID}
        shelves={shelves.map((s) => ({
          ShelfID: s.ShelfID,
          Name: s.Name,
        }))}
        messages={messages}
        returnHref="/"
      />
    </AppShell>
  );
}
