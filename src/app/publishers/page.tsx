import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { syncDirectoryFromCatalog } from "@/lib/credits";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { PublishersPanel } from "@/components/publishers/publishers-panel";
import { redirect } from "next/navigation";

export default async function PublishersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; edit?: string }>;
}) {
  const { q, edit } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  const messages = t("fa");
  await ensureAdminBootstrap().catch(() => undefined);
  const isAdmin = await isAdminUser(session.user.id);
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);
  const libraries = await listOwnerLibraries(session.user.id);
  await syncDirectoryFromCatalog(session.user.id);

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
        <h1 className="library-hero__title">{messages.publisherTitle}</h1>
        {messages.publisherSubtitle ? (
          <p className="library-hero__meta">{messages.publisherSubtitle}</p>
        ) : null}
      </section>
      <PublishersPanel
        messages={pickMessages(messages, "src/components/publishers/publishers-panel")}
        isAdmin={isAdmin}
        initialQuery={q ?? ""}
        initialEdit={edit === "1"}
      />
    </AppShell>
  );
}