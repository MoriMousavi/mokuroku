"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookCountBadge } from "@/components/library/book-count-badge";
import type { KeywordStat } from "@/lib/keywords";

export function KeywordManager({
  onPick,
}: {
  onPick: (keyword: string) => void;
}) {
  const [items, setItems] = useState<KeywordStat[]>([]);

  useEffect(() => {
    void fetch("/api/keywords")
      .then((r) => r.json())
      .then((d: { keywords?: KeywordStat[] }) => setItems(d.keywords ?? []))
      .catch(() => {});
  }, []);

  if (items.length === 0) {
    return (
      <section className="settings-card keyword-manager">
        <h2 className="settings-card__title">کلیدواژه‌ها</h2>
        <p className="settings-card__hint">
          هنوز کلیدواژه‌ای ثبت نشده. هنگام افزودن یا اصلاح کتاب، کلیدواژه با معنا
          بنویسید تا اینجا برای جستجو ظاهر شود.
        </p>
        <p className="settings-card__hint">
          <Link href="/keywords">مدیریت فهرست کلیدواژه‌ها</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="settings-card keyword-manager">
      <h2 className="settings-card__title">کلیدواژه‌ها</h2>
      <p className="settings-card__hint">
        روی کلیدواژه بزنید تا کتاب‌هایش جستجو شود. مدیریت کامل در{" "}
        <Link href="/keywords">فهرست کلیدواژه‌ها</Link>.
      </p>
      <ul className="keyword-manager__list">
        {items.map((item) => (
          <li key={item.KeywordID} className="keyword-chip">
            <button
              type="button"
              className="keyword-chip__main"
              onClick={() => onPick(item.Term)}
            >
              <span className="keyword-chip__term">{item.Term}</span>
              {item.Meaning ? (
                <span className="keyword-chip__meaning">
                  {item.Meaning.length > 60
                    ? `${item.Meaning.slice(0, 60).trim()}…`
                    : item.Meaning}
                </span>
              ) : null}
              {item.NameEn ? (
                <span className="keyword-chip__en" lang="en" dir="ltr">
                  {item.NameEn}
                </span>
              ) : null}
              <BookCountBadge count={item.BookCount} label="کتاب" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
