import { auth } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureLibraryCatalog } from "@/lib/books";
import {
  ensureDefaultLibrary,
  getOwnedLibrary,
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
import { PageClose } from "@/components/ui/page-close";
import { redirect } from "next/navigation";

type PageProps = {
  searchParams: Promise<{
    libraryId?: string;
    schemeId?: string;
    shelfId?: string;
  }>;
};

export default async function NewBookPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const params = await searchParams;
  const messages = t("fa");
  const libraries = await listOwnerLibraries(session.user.id);
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);

  let library =
    params.libraryId
      ? await getOwnedLibrary(session.user.id, params.libraryId)
      : null;
  if (!library) {
    library = defaultLibrary;
  }

  const schemes = await listLibrarySchemes(library.LibraryID);
  let activeScheme =
    schemes.find((s) => s.ShelfSchemeID === params.schemeId) ??
    schemes.find((s) => s.IsDefault) ??
    schemes[0] ??
    null;
  if (!activeScheme) {
    activeScheme = await ensureDefaultScheme(
      library.LibraryID,
      session.user.id,
    );
  }

  await ensureLibraryCatalog(
    library.LibraryID,
    session.user.id,
    activeScheme.ShelfSchemeID,
  );

  const shelves = await listSchemeShelves(activeScheme.ShelfSchemeID);
  const initialShelfID = shelves.some((s) => s.ShelfID === params.shelfId)
    ? params.shelfId
    : undefined;

  const schemeList = schemes.length ? schemes : [activeScheme];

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
      <header className="page-header catalog-header has-close">
        <PageClose />
        <p className="type-meta catalog-header__eyebrow brand-en" lang="en" dir="ltr">
          {brand.APP_NAME_EN}
        </p>
        <h1 className="page-header__title type-page-title">
          {messages.addBookTitle}
        </h1>
        <p className="page-header__desc type-secondary">
          {messages.addBookSubtitle}
        </p>
      </header>

      <AddBookForm
        libraries={libraries.map((lib) => ({
          LibraryID: lib.LibraryID,
          Name: lib.Name,
          IsDefault: !!lib.IsDefault,
        }))}
        initialLibraryID={library.LibraryID}
        initialSchemeID={activeScheme.ShelfSchemeID}
        initialShelfID={initialShelfID}
        initialSchemes={schemeList
          .filter((s) => s.SchemeKind !== "author_auto" && s.SchemeKind !== "publisher_auto")
          .map((s) => ({
          ShelfSchemeID: s.ShelfSchemeID,
          Name: s.Name,
          IsDefault: !!s.IsDefault,
        }))}
        initialShelves={shelves.map((s) => ({
          ShelfID: s.ShelfID,
          Name: s.Name,
        }))}
        messages={pickMessages(messages, "src/components/library/add-book-form")}
      />
    </AppShell>
  );
}
