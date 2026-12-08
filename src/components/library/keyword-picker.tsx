"use client";

import { Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { KeywordRef } from "@/lib/keywords";
import { cn } from "@/lib/utils";

type KeywordOption = KeywordRef & { BookCount?: number };

function meaningSnippet(meaning: string, max = 72): string {
  const t = meaning.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max).trim()}…`;
}

export function KeywordPicker({
  values,
  onChange,
  disabled = false,
  id,
}: {
  values: KeywordRef[];
  onChange: (next: KeywordRef[]) => void;
  disabled?: boolean;
  id?: string;
}) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<KeywordOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draftTerm, setDraftTerm] = useState("");
  const [draftMeaning, setDraftMeaning] = useState("");
  const [draftNameEn, setDraftNameEn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedIds = useMemo(
    () => new Set(values.map((v) => v.KeywordID)),
    [values],
  );

  const load = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const url = q.trim()
        ? `/api/keywords?q=${encodeURIComponent(q.trim())}`
        : "/api/keywords";
      const res = await fetch(url);
      const data = (await res.json()) as { keywords?: KeywordOption[] };
      if (res.ok) setOptions(data.keywords ?? []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load(query);
    }, 180);
    return () => window.clearTimeout(handle);
  }, [query, load]);

  const remaining = options.filter((o) => !selectedIds.has(o.KeywordID));

  function pick(item: KeywordOption) {
    if (selectedIds.has(item.KeywordID)) return;
    onChange([
      ...values,
      {
        KeywordID: item.KeywordID,
        Term: item.Term,
        Meaning: item.Meaning,
        NameEn: item.NameEn,
      },
    ]);
    setQuery("");
    setCreating(false);
    setError(null);
  }

  function remove(id: string) {
    onChange(values.filter((v) => v.KeywordID !== id));
  }

  function startCreate(termHint?: string) {
    setCreating(true);
    setDraftTerm(termHint?.trim() || query.trim());
    setDraftMeaning("");
    setDraftNameEn("");
    setError(null);
  }

  async function saveNew() {
    const Term = draftTerm.trim();
    const Meaning = draftMeaning.trim();
    const NameEn = draftNameEn.trim();
    if (!Term || !Meaning) {
      setError("واژه و معنا هر دو لازم‌اند.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/keywords", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ Term, Meaning, NameEn }),
      });
      const data = (await res.json()) as {
        error?: string;
        created?: boolean;
        keyword?: KeywordOption;
      };
      if (!res.ok || !data.keyword) {
        setError(
          data.error === "meaning_required" || data.error === "term_required"
            ? "واژه و معنا هر دو لازم‌اند."
            : "ثبت کلیدواژه ممکن نشد.",
        );
        return;
      }
      // Same term+meaning already exists → pick that entry (no duplicate).
      pick(data.keyword);
      setCreating(false);
      void load(query);
    } finally {
      setBusy(false);
    }
  }

  const sameTermOptions = draftTerm.trim()
    ? options.filter(
        (o) =>
          o.Term.trim() === draftTerm.trim() &&
          !selectedIds.has(o.KeywordID),
      )
    : [];

  return (
    <div className={cn("keyword-picker")} dir="rtl" id={id}>
      {values.length > 0 ? (
        <ul className="keyword-picker__chips">
          {values.map((v) => (
            <li key={v.KeywordID} className="keyword-picker__chip">
              <span className="keyword-picker__chip-term">{v.Term}</span>
              {v.Meaning ? (
                <span className="keyword-picker__chip-meaning">
                  {meaningSnippet(v.Meaning, 40)}
                </span>
              ) : null}
              {v.NameEn ? (
                <span className="keyword-picker__chip-en" lang="en" dir="ltr">
                  {v.NameEn}
                </span>
              ) : null}
              <button
                type="button"
                aria-label={`حذف ${v.Term}`}
                disabled={disabled}
                onClick={() => remove(v.KeywordID)}
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {!creating ? (
        <div className="keyword-picker__search">
          <label className="keyword-picker__search-field">
            <Search size={15} aria-hidden />
            <input
              className="ui-input"
              value={query}
              disabled={disabled}
              placeholder="جستجوی کلیدواژه، معنا یا معادل انگلیسی…"
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => startCreate()}
          >
            <Plus size={14} />
            معنای تازه
          </Button>
        </div>
      ) : (
        <div className="keyword-picker__create surface-panel">
          <p className="keyword-picker__create-hint">
            واژهٔ یکسان با معنای متفاوت، کلیدواژهٔ جداست. اگر معنا همان باشد، از
            فهرست موجود انتخاب کنید.
          </p>
          <div className="add-book__grid">
            <div className="add-book__field">
              <Label htmlFor={`${id ?? "kw"}-term`}>کلیدواژه</Label>
              <Input
                id={`${id ?? "kw"}-term`}
                value={draftTerm}
                disabled={busy || disabled}
                maxLength={120}
                onChange={(e) => setDraftTerm(e.target.value)}
              />
            </div>
            <div className="add-book__field">
              <Label htmlFor={`${id ?? "kw"}-en`}>معادل انگلیسی</Label>
              <Input
                id={`${id ?? "kw"}-en`}
                value={draftNameEn}
                disabled={busy || disabled}
                maxLength={200}
                dir="ltr"
                lang="en"
                onChange={(e) => setDraftNameEn(e.target.value)}
              />
            </div>
            <div className="add-book__field add-book__field--wide">
              <Label htmlFor={`${id ?? "kw"}-meaning`}>معنا / توضیح</Label>
              <textarea
                id={`${id ?? "kw"}-meaning`}
                className="ui-input keyword-picker__meaning"
                value={draftMeaning}
                disabled={busy || disabled}
                rows={3}
                maxLength={4000}
                onChange={(e) => setDraftMeaning(e.target.value)}
              />
            </div>
          </div>
          {sameTermOptions.length > 0 ? (
            <div className="keyword-picker__same-term">
              <p className="keyword-picker__same-term-title">
                معانی ثبت‌شده برای «{draftTerm.trim()}»:
              </p>
              <ul className="keyword-picker__results">
                {sameTermOptions.map((item) => (
                  <li key={item.KeywordID}>
                    <button
                      type="button"
                      className="keyword-picker__result"
                      disabled={disabled}
                      onClick={() => pick(item)}
                    >
                      <span className="keyword-picker__result-term">
                        {item.Term}
                      </span>
                      <span className="keyword-picker__result-meaning">
                        {meaningSnippet(item.Meaning)}
                      </span>
                      {item.NameEn ? (
                        <span
                          className="keyword-picker__result-en"
                          lang="en"
                          dir="ltr"
                        >
                          {item.NameEn}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {error ? <p className="form-error">{error}</p> : null}
          <div className="keyword-picker__create-actions">
            <Button
              type="button"
              disabled={busy || disabled}
              onClick={() => void saveNew()}
            >
              ذخیرهٔ معنا
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setCreating(false);
                setError(null);
              }}
            >
              انصراف
            </Button>
          </div>
        </div>
      )}

      {!creating && (loading || remaining.length > 0 || query.trim()) ? (
        <ul className="keyword-picker__results" aria-live="polite">
          {remaining.map((item) => (
            <li key={item.KeywordID}>
              <button
                type="button"
                className="keyword-picker__result"
                disabled={disabled}
                onClick={() => pick(item)}
              >
                <span className="keyword-picker__result-term">{item.Term}</span>
                <span className="keyword-picker__result-meaning">
                  {meaningSnippet(item.Meaning)}
                </span>
                {item.NameEn ? (
                  <span
                    className="keyword-picker__result-en"
                    lang="en"
                    dir="ltr"
                  >
                    {item.NameEn}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
          {!loading && remaining.length === 0 && query.trim() ? (
            <li>
              <button
                type="button"
                className="keyword-picker__result keyword-picker__result--create"
                disabled={disabled}
                onClick={() => startCreate(query)}
              >
                معنای تازه برای «{query.trim()}»
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
