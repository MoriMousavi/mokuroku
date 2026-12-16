import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import type { AnnualReadingStats } from "@/lib/reading-stats";
import { RatingBadge } from "@/components/ui/rating-badge";
import { ReadingYearShelves } from "@/components/reading/reading-year-shelves";
import { toPersianDigits } from "@/lib/persian-digits";

function formatCount(n: number, locale: "fa" | "en") {
  return locale === "fa"
    ? new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 }).format(n)
    : String(n);
}

function formatYear(year: number, locale: "fa" | "en") {
  return locale === "fa" ? toPersianDigits(year) : String(year);
}

export function AnnualReadingStatsPanel({
  stats,
  messages,
  locale = "fa",
  showShelves = true,
}: {
  stats: AnnualReadingStats;
  messages: Messages;
  locale?: "fa" | "en";
  showShelves?: boolean;
}) {
  const maxMonth = Math.max(1, ...stats.months.map((m) => m.count));
  const maxYear = Math.max(1, ...stats.years.map((y) => y.count));
  const chartHeight = 88;
  const hasAnyActivity =
    stats.totalFinished > 0 || stats.readingNow > 0 || stats.undatedFinished > 0;
  const hasDatedFinishes = stats.months.some((m) => m.count > 0);
  const datedInYears = stats.years.reduce((sum, y) => sum + y.count, 0);

  return (
    <section className="reading-year" aria-labelledby="reading-year-title">
      <header className="reading-year__head">
        <div>
          <h2 id="reading-year-title" className="reading-year__title">
            {messages.readingYearTitle} {formatYear(stats.focusYear, locale)}
          </h2>
          <p className="reading-year__subtitle">{messages.readingYearSubtitle}</p>
        </div>
      </header>

      {!hasAnyActivity ? (
        <p className="reading-year__empty">{messages.readingYearEmpty}</p>
      ) : null}

      <dl className="reading-year__metrics">
        <div className="reading-year__metric">
          <dt>{messages.readingYearFinished}</dt>
          <dd>{formatCount(stats.finishedThisYear, locale)}</dd>
        </div>
        <div className="reading-year__metric">
          <dt>{messages.readingYearInProgress}</dt>
          <dd>{formatCount(stats.readingNow, locale)}</dd>
        </div>
        <div className="reading-year__metric">
          <dt>{messages.readingYearAvgRating}</dt>
          <dd>
            {stats.avgRatingThisYear != null ? (
              <RatingBadge
                value={stats.avgRatingThisYear}
                label={messages.readingYearAvgRating}
                locale={locale}
              />
            ) : (
              messages.readingYearNoRating
            )}
          </dd>
        </div>
        <div className="reading-year__metric">
          <dt>{messages.readingYearTotal}</dt>
          <dd>{formatCount(stats.totalFinished, locale)}</dd>
        </div>
      </dl>

      {stats.undatedFinished > 0 ? (
        <p className="reading-year__note">
          {messages.readingYearUndated.replace(
            "{count}",
            formatCount(stats.undatedFinished, locale),
          )}
        </p>
      ) : null}

      {datedInYears > 0 ? (
        <p className="reading-year__note reading-year__note--quiet">
          {messages.readingYearDatedReconcile
            .replace("{dated}", formatCount(datedInYears, locale))
            .replace("{total}", formatCount(stats.totalFinished, locale))}
        </p>
      ) : null}

      <div className="reading-year__chart-block">
        <p className="reading-year__chart-label">{messages.readingYearMonthly}</p>
        {!hasDatedFinishes && stats.totalFinished > 0 ? (
          <p className="reading-year__empty reading-year__empty--soft">
            {messages.readingYearNoDated}
          </p>
        ) : null}
        <div
          className="reading-year__chart"
          role="img"
          aria-label={messages.readingYearMonthly}
        >
          <svg
            className="reading-year__bars"
            viewBox={`0 0 ${stats.months.length * 28} ${chartHeight + 22}`}
            preserveAspectRatio="xMidYMid meet"
          >
            {stats.months.map((month, index) => {
              const barMax = chartHeight - 6;
              const h =
                month.count === 0
                  ? 2
                  : Math.max(4, Math.round((month.count / maxMonth) * barMax));
              const x = index * 28 + 6;
              const y = chartHeight - h;
              return (
                <g key={month.month}>
                  <title>
                    {month.label}: {formatCount(month.count, locale)}
                  </title>
                  <rect
                    className={
                      month.count > 0
                        ? "reading-year__bar is-active"
                        : "reading-year__bar"
                    }
                    x={x}
                    y={y}
                    width={16}
                    height={h}
                    rx={3}
                  />
                  <text
                    className="reading-year__tick"
                    x={x + 8}
                    y={chartHeight + 14}
                    textAnchor="middle"
                  >
                    {locale === "fa"
                      ? toPersianDigits(month.month)
                      : String(month.month)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="reading-year__years-block">
        <p className="reading-year__chart-label">{messages.readingYearTrend}</p>
        {stats.years.length === 0 ? (
          <p className="reading-year__empty reading-year__empty--soft">
            {messages.readingYearNoYearShelves}
          </p>
        ) : (
          <ul className="reading-year__years">
            {stats.years.map((item) => {
              const pct = Math.round((item.count / maxYear) * 100);
              const isFocus = item.year === stats.focusYear;
              return (
                <li
                  key={item.year}
                  className={
                    isFocus
                      ? "reading-year__year is-focus"
                      : "reading-year__year"
                  }
                >
                  <Link
                    href={`/reading/stats/${item.year}`}
                    className="reading-year__year-link"
                  >
                    <span className="reading-year__year-label">
                      {formatYear(item.year, locale)}
                    </span>
                    <span className="reading-year__year-track" aria-hidden>
                      <span
                        className="reading-year__year-fill"
                        style={{
                          width: `${Math.max(item.count > 0 ? 8 : 0, pct)}%`,
                        }}
                      />
                    </span>
                    <span className="reading-year__year-count">
                      {formatCount(item.count, locale)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {showShelves && stats.yearShelves.length > 0 ? (
        <div className="reading-year__shelves-block">
          <p className="reading-year__chart-label">
            {messages.readingYearShelves}
          </p>
          <ReadingYearShelves
            shelves={stats.yearShelves}
            messages={messages}
            locale={locale}
            focusYear={stats.focusYear}
          />
        </div>
      ) : null}
    </section>
  );
}
