import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import { getAnnualReadingStats } from "@/lib/reading-stats";
import { AppShell } from "@/components/layout/app-shell";
import { ReadingYearShelves } from "@/components/reading/reading-year-shelves";
import { RatingBadge } from "@/components/ui/rating-badge";
import { toPersianDigits } from "@/lib/persian-digits";

function formatCount(n: number) {
  return new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 }).format(n);
}

export default async function ReadingYearShelfPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const { year: yearParam } = await params;
  const year = Number(yearParam);
  if (!Number.isFinite(year) || year < 1 || year > 9999) {
    notFound();
  }
  const focusYear = Math.trunc(year);

  const messages = t("fa");
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);
  const [libraries, readingStats] = await Promise.all([
    listOwnerLibraries(session.user.id),
    getAnnualReadingStats(session.user.id, focusYear),
  ]);

  const shelf = readingStats.yearShelves.find((s) => s.Year === focusYear);
  if (!shelf) {
    notFound();
  }

  const yearLabel = toPersianDigits(focusYear);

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
        <p className="reading-year__back-wrap">
          <Link href="/reading/stats" className="reading-year__back">
            {messages.readingYearBackToStats}
          </Link>
        </p>
        <h1 className="library-hero__title">
          {messages.readingYearShelfTitle.replace("{year}", yearLabel)}
        </h1>
      </section>
      <div className="library-stage">
        <section className="reading-year reading-year--detail" dir="rtl">
          <dl className="reading-year__metrics reading-year__metrics--compact">
            <div className="reading-year__metric">
              <dt>{messages.readingYearFinished}</dt>
              <dd>{formatCount(shelf.Count)}</dd>
            </div>
            <div className="reading-year__metric">
              <dt>{messages.readingYearAvgRating}</dt>
              <dd>
                {readingStats.avgRatingThisYear != null ? (
                  <RatingBadge
                    value={readingStats.avgRatingThisYear}
                    label={messages.readingYearAvgRating}
                    locale="fa"
                  />
                ) : (
                  messages.readingYearNoRating
                )}
              </dd>
            </div>
          </dl>
          <ReadingYearShelves
            shelves={readingStats.yearShelves}
            messages={pickMessages(messages, "src/components/reading/reading-year-shelves")}
            locale="fa"
            focusYear={focusYear}
            highlightYear={focusYear}
          />
        </section>
      </div>
    </AppShell>
  );
}
