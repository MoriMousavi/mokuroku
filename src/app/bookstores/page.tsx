import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { BookstoresPanel } from "@/components/bookstores/bookstores-panel";

export default async function BookstoresPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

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
        <h1 className="library-hero__title">کتابفروشی‌ها</h1>
        <p className="library-hero__meta">
          محل خرید کتاب‌ها؛ با لمس هر کتابفروشی کتاب‌های خریده‌شده از آن را ببینید.
        </p>
      </section>
      <section className="tool-panel">
        <BookstoresPanel />
      </section>
    </AppShell>
  );
}
