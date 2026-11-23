import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import {
  ensureDefaultLibrary,
  getOwnedLibrary,
  listLibraryShelves,
  listOwnerLibraries,
} from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { LibraryView } from "@/components/library/library-view";
import { notFound, redirect } from "next/navigation";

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
  await ensureDefaultLibrary(session.user.id);

  const library = await getOwnedLibrary(session.user.id, libraryId);
  if (!library) {
    notFound();
  }

  if (library.IsDefault) {
    redirect("/");
  }

  const libraries = await listOwnerLibraries(session.user.id);
  const shelfRows = await listLibraryShelves(library.LibraryID);
  const displayName = session.user.name ?? session.user.email ?? "";

  return (
    <AppShell
      libraries={libraries.map((lib) => ({
        LibraryID: lib.LibraryID,
        Name: lib.Name,
        IsDefault: !!lib.IsDefault,
      }))}
      activeLibraryID={library.LibraryID}
      labels={appShellLabels(messages)}
    >
      <LibraryView
        name={library.Name}
        accessLevel={library.AccessLevel}
        isDefault={!!library.IsDefault}
        shelfNames={shelfRows.map((s) => s.Name)}
        messages={messages}
        ownerLabel={displayName || undefined}
      />
    </AppShell>
  );
}
