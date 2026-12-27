import Link from "next/link";
import { auth } from "@/lib/auth";
import { getPublicLibraryDetail } from "@/lib/explore";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { PublicLibraryDetail } from "@/components/explore/public-library-detail";
import { notFound, redirect } from "next/navigation";

type PageProps = { params: Promise<{ libraryId: string }> };

export default async function PublicLibraryPage({ params }: PageProps) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  const { libraryId } = await params;
  const detail = await getPublicLibraryDetail(libraryId);
  if (!detail) notFound();

  const messages = t("fa");
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);
  const libraries = await listOwnerLibraries(session.user.id);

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
        <div className="library-hero__row">
          <div className="library-hero__title-wrap">
            <h1 className="library-hero__title">{detail.library.Name}</h1>
            <p className="library-hero__meta">{messages.explorePublicLibrary}</p>
          </div>
        </div>
        <p className="library-hero__meta">
          <Link href="/explore">{messages.navExplore}</Link>
        </p>
      </section>
      <PublicLibraryDetail
        library={detail.library}
        books={detail.books}
        messages={pickMessages(messages, "src/components/explore/public-library-detail")}
      />
    </AppShell>
  );
}