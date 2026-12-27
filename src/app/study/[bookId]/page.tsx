import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { getBookDetailForUser } from "@/lib/books";
import { getBookStudy } from "@/lib/book-study";
import { AppShell } from "@/components/layout/app-shell";
import { StudyDossier } from "@/components/study/study-dossier";

export default async function StudyDossierPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  const book = await getBookDetailForUser(session.user.id, bookId);
  if (!book) notFound();
  let study;
  try {
    study = await getBookStudy(session.user.id, bookId);
  } catch {
    notFound();
  }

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
      <StudyDossier book={book} study={study} messages={pickMessages(messages, "src/components/study/study-dossier")} />
    </AppShell>
  );
}
