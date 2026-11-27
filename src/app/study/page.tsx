import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { StudyExplorer } from "@/components/study/study-explorer";

export default async function StudyPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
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
        <h1 className="library-hero__title">دفتر مطالعه</h1>
        <p className="library-hero__meta">
          شخصیت‌ها، نقل‌قول‌ها، یادداشت‌ها و نقشهٔ محتوای همهٔ کتاب‌ها
        </p>
      </section>
      <section className="tool-panel">
        <StudyExplorer initialQuery={(q ?? "").trim()} />
      </section>
    </AppShell>
  );
}
