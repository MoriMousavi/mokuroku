"use client";

import { useEffect, useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import type { KeywordStat } from "@/lib/keywords";

export function KeywordManager({ onPick }: { onPick: (keyword: string) => void }) {
  const [items, setItems] = useState<KeywordStat[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch("/api/keywords")
      .then((r) => r.json())
      .then((d: { keywords?: KeywordStat[] }) => setItems(d.keywords ?? []))
      .catch(() => {});
  }, []);

  async function rewrite(from: string, to: string | null) {
    setBusy(true);
    try {
      const res = await fetch("/api/keywords", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ From: from, To: to }),
      });
      const data = (await res.json()) as { keywords?: KeywordStat[] };
      if (res.ok) setItems(data.keywords ?? []);
      setEditing(null);
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) {
    return (
      <section className="settings-card keyword-manager">
        <h2 className="settings-card__title">کلیدواژه‌ها</h2>
        <p className="settings-card__hint">
          هنوز کلیدواژه‌ای ثبت نشده. هنگام افزودن یا اصلاح کتاب، کلیدواژه
          بنویسید تا اینجا برای جستجو ظاهر شود.
        </p>
      </section>
    );
  }

  return (
    <section className="settings-card keyword-manager">
      <h2 className="settings-card__title">کلیدواژه‌ها</h2>
      <p className="settings-card__hint">
        روی کلیدواژه بزنید تا کتاب‌هایش جستجو شود؛ با مداد نامش را عوض کنید.
      </p>
      <ul className="keyword-manager__list">
        {items.map((item) => (
          <li key={item.Keyword} className="keyword-chip">
            {editing === item.Keyword ? (
              <form
                className="keyword-chip__edit"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (draft.trim()) void rewrite(item.Keyword, draft.trim());
                }}
              >
                <input
                  className="ui-input keyword-chip__input"
                  value={draft}
                  autoFocus
                  maxLength={80}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <button type="submit" className="keyword-chip__icon" disabled={busy} aria-label="ذخیره">
                  <Check size={15} />
                </button>
                <button
                  type="button"
                  className="keyword-chip__icon"
                  aria-label="انصراف"
                  onClick={() => setEditing(null)}
                >
                  <X size={15} />
                </button>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  className="keyword-chip__main"
                  onClick={() => onPick(item.Keyword)}
                >
                  <span>{item.Keyword}</span>
                  <span className="keyword-chip__count">
                    {item.BookCount.toLocaleString("fa-IR")}
                  </span>
                </button>
                <button
                  type="button"
                  className="keyword-chip__icon"
                  aria-label={`تغییر نام ${item.Keyword}`}
                  onClick={() => {
                    setEditing(item.Keyword);
                    setDraft(item.Keyword);
                  }}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="keyword-chip__icon"
                  aria-label={`حذف ${item.Keyword}`}
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`کلیدواژهٔ «${item.Keyword}» از همهٔ کتاب‌ها حذف شود؟`)) {
                      void rewrite(item.Keyword, null);
                    }
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
