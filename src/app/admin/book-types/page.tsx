import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { BookTypesPanel } from "@/components/admin/book-types-panel";
import { redirect } from "next/navigation";

export default async function AdminBookTypesPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) redirect("/");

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
        <h1 className="library-hero__title">{messages.bookTypesAdminTitle}</h1>
      </section>
      <BookTypesPanel messages={pickMessages(messages, "src/components/admin/book-types-panel")} />
    </AppShell>
  );
}
