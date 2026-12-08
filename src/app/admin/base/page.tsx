import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { t } from "@/lib/i18n";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { GenreAdminPanel } from "@/components/genres/genre-admin-panel";
import { redirect } from "next/navigation";

export default async function AdminBaseInfoPage() {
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
        <h1 className="library-hero__title">{messages.adminBaseTitle}</h1>
        <p className="library-hero__meta">{messages.adminBaseSubtitle}</p>
      </section>
      <section className="settings-card">
        <h2 className="settings-card__title">{messages.genreAdminSection}</h2>
        <p className="settings-card__hint">{messages.genreAdminHint}</p>
      </section>
      <GenreAdminPanel messages={messages} />
    </AppShell>
  );
}
