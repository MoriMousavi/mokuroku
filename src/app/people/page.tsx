import { auth } from "@/lib/auth";
import { syncDirectoryFromCatalog } from "@/lib/credits";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { PeoplePanel } from "@/components/people/people-panel";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { redirect } from "next/navigation";

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; edit?: string }>;
}) {
  const { q, edit } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  const messages = t("fa");
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);
  const libraries = await listOwnerLibraries(session.user.id);
  // Backfill only once per process warm-up path; heavy sync on every click hurts UX.
  await syncDirectoryFromCatalog(session.user.id).catch(() => undefined);
  await ensureAdminBootstrap().catch(() => undefined);
  const isAdmin = await isAdminUser(session.user.id);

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
        <h1 className="library-hero__title">{messages.personTitle}</h1>
        {messages.personSubtitle ? (
          <p className="library-hero__meta">{messages.personSubtitle}</p>
        ) : null}
      </section>
      <PeoplePanel
        messages={pickMessages(messages, "src/components/people/people-panel")}
        initialQuery={q ?? ""}
        initialEdit={edit === "1"}
        isAdmin={isAdmin}
      />
    </AppShell>
  );
}