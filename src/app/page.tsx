import { auth } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { AppShell } from "@/components/layout/app-shell";
import { redirect } from "next/navigation";

export default async function HomePage() {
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
  const displayName = session.user.name ?? session.user.email ?? "";

  return (
    <AppShell
      libraries={libraries.map((lib) => ({
        LibraryID: lib.LibraryID,
        Name: lib.Name,
        IsDefault: !!lib.IsDefault,
      }))}
      activeLibraryID={defaultLibrary.LibraryID}
      labels={{
        openMenu: messages.openMenu,
        closeMenu: messages.closeMenu,
        libraries: messages.navLibraries,
        comingSoon: messages.navComingSoon,
        explore: messages.navExplore,
        reading: messages.navReading,
        lending: messages.navLending,
        logout: messages.logout,
      }}
    >
      <section className="library-hero">
        <p className="library-hero__kicker">{brand.APP_NAME}</p>
        <h1 className="library-hero__title">{defaultLibrary.Name}</h1>
        <p className="library-hero__meta">
          {messages.accessPrivate}
          {displayName ? ` · ${displayName}` : ""}
        </p>
      </section>

      <section className="library-surface">
        <div className="library-empty">
          <div className="library-empty__mark" aria-hidden />
          <h2 className="library-empty__title">{messages.libraryEmptyTitle}</h2>
          <p className="library-empty__body">{messages.libraryEmptyBody}</p>
          <p className="library-empty__hint">{messages.homePlaceholder}</p>
        </div>
      </section>
    </AppShell>
  );
}
