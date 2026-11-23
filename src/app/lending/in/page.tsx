import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { redirect } from "next/navigation";

export default async function BorrowedPage() {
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
        <h1 className="library-hero__title">{messages.navBorrowed}</h1>
      </section>
      <section className="reading-void" aria-label={messages.lendingSoonTitle}>
        <div className="reading-void__mark" aria-hidden />
        <p className="reading-void__title">{messages.lendingSoonTitle}</p>
        <p className="reading-void__body">{messages.lendingBorrowedBody}</p>
      </section>
    </AppShell>
  );
}
