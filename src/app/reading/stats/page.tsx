import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { getAnnualReadingStats } from "@/lib/reading-stats";
import { AppShell } from "@/components/layout/app-shell";
import { AnnualReadingStatsPanel } from "@/components/reading/annual-reading-stats";
import { redirect } from "next/navigation";

export default async function ReadingStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const params = await searchParams;
  const yearRaw = params.year?.trim() ?? "";
  const parsedYear = yearRaw ? Number(yearRaw) : NaN;
  const focusYear =
    Number.isFinite(parsedYear) && parsedYear >= 1 && parsedYear <= 9999
      ? Math.trunc(parsedYear)
      : undefined;

  const messages = t("fa");
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);
  const [libraries, readingStats] = await Promise.all([
    listOwnerLibraries(session.user.id),
    getAnnualReadingStats(session.user.id, focusYear),
  ]);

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
        <h1 className="library-hero__title">{messages.navReadingStats}</h1>
      </section>
      <div className="library-stage">
        <AnnualReadingStatsPanel stats={readingStats} messages={pickMessages(messages, "src/components/reading/annual-reading-stats")} />
      </div>
    </AppShell>
  );
}
