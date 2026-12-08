"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";
import type { KeywordStat } from "@/lib/keywords";

export function KeywordsPanel({ messages }: { messages: Messages }) {
  const [items, setItems] = useState<KeywordStat[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTerm, setDraftTerm] = useState("");
  const [draftMeaning, setDraftMeaning] = useState("");
  const [draftNameEn, setDraftNameEn] = useState("");
  const [creating, setCreating] = useState(false);
  const [newTerm, setNewTerm] = useState("");
  const [newMeaning, setNewMeaning] = useState("");
  const [newNameEn, setNewNameEn] = useState("");

  const load = useCallback(async (q: string) => {
    const url = q.trim()
      ? `/api/keywords?q=${encodeURIComponent(q.trim())}`
      : "/api/keywords";
    const res = await fetch(url);
    const data = (await res.json()) as { keywords?: KeywordStat[] };
    if (res.ok) setItems(data.keywords ?? []);
  }, []);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load(query);
    }, 160);
    return () => window.clearTimeout(handle);
  }, [query, load]);

  async function createKeyword() {
    if (!newTerm.trim() || !newMeaning.trim()) {
      setError("واژه و معنا هر دو لازم‌اند.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/keywords", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Term: newTerm.trim(),
          Meaning: newMeaning.trim(),
          NameEn: newNameEn.trim(),
        }),
      });
      const data = (await res.json()) as {
        created?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(
          data.error === "meaning_required" || data.error === "term_required"
            ? "واژه و معنا هر دو لازم‌اند."
            : messages.bookSaveError,
        );
        return;
      }
      if (data.created === false) {
        setError(messages.keywordDuplicate);
      }
      setCreating(false);
      setNewTerm("");
      setNewMeaning("");
      setNewNameEn("");
      await load(query);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(keywordID: string) {
    if (!draftTerm.trim() || !draftMeaning.trim()) {
      setError("واژه و معنا هر دو لازم‌اند.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/keywords", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Mode: "update",
          KeywordID: keywordID,
          Term: draftTerm.trim(),
          Meaning: draftMeaning.trim(),
          NameEn: draftNameEn.trim(),
        }),
      });
      const data = (await res.json()) as {
        keywords?: KeywordStat[];
        error?: string;
      };
      if (!res.ok) {
        setError(
          data.error === "duplicate_identity"
            ? messages.keywordDuplicate
            : messages.bookSaveError,
        );
        return;
      }
      setItems(data.keywords ?? []);
      setEditingId(null);
    } finally {
      setBusy(false);
    }
  }

  async function remove(keywordID: string) {
    if (!window.confirm(messages.keywordDeleteConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/keywords", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ Mode: "delete", KeywordID: keywordID }),
      });
      const data = (await res.json()) as { keywords?: KeywordStat[] };
      if (res.ok) setItems(data.keywords ?? []);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="library-stage" dir="rtl">
      <div className="keywords-panel__toolbar">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={messages.keywordSearchPlaceholder}
          aria-label={messages.keywordSearchPlaceholder}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setCreating((v) => !v);
            setError(null);
          }}
        >
          {messages.keywordCreate}
        </Button>
      </div>

      {creating ? (
        <section className="settings-card keywords-panel__create">
          <div className="add-book__grid">
            <div className="add-book__field">
              <Label htmlFor="kw-new-term">{messages.bookKeywords}</Label>
              <Input
                id="kw-new-term"
                value={newTerm}
                maxLength={120}
                onChange={(e) => setNewTerm(e.target.value)}
              />
            </div>
            <div className="add-book__field">
              <Label htmlFor="kw-new-en">{messages.bookKeywordNameEn}</Label>
              <Input
                id="kw-new-en"
                value={newNameEn}
                maxLength={200}
                dir="ltr"
                lang="en"
                onChange={(e) => setNewNameEn(e.target.value)}
              />
            </div>
            <div className="add-book__field add-book__field--wide">
              <Label htmlFor="kw-new-meaning">{messages.bookKeywordMeaning}</Label>
              <textarea
                id="kw-new-meaning"
                className="ui-input"
                rows={3}
                maxLength={4000}
                value={newMeaning}
                onChange={(e) => setNewMeaning(e.target.value)}
              />
            </div>
          </div>
          <div className="keywords-panel__create-actions">
            <Button type="button" disabled={busy} onClick={() => void createKeyword()}>
              ذخیره
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setCreating(false)}
            >
              انصراف
            </Button>
          </div>
        </section>
      ) : null}

      {error ? <p className="form-error">{error}</p> : null}

      {items.length === 0 ? (
        <p className="settings-card__hint">{messages.keywordEmpty}</p>
      ) : (
        <ul className="keywords-panel__list">
          {items.map((item) => (
            <li key={item.KeywordID} className="directory-card keywords-panel__row">
              {editingId === item.KeywordID ? (
                <div className="directory-card__edit">
                  <div className="add-book__grid">
                    <div className="add-book__field">
                      <Label>کلیدواژه</Label>
                      <Input
                        value={draftTerm}
                        maxLength={120}
                        onChange={(e) => setDraftTerm(e.target.value)}
                      />
                    </div>
                    <div className="add-book__field">
                      <Label>{messages.bookKeywordNameEn}</Label>
                      <Input
                        value={draftNameEn}
                        maxLength={200}
                        dir="ltr"
                        lang="en"
                        onChange={(e) => setDraftNameEn(e.target.value)}
                      />
                    </div>
                    <div className="add-book__field add-book__field--wide">
                      <Label>{messages.bookKeywordMeaning}</Label>
                      <textarea
                        className="ui-input"
                        rows={3}
                        maxLength={4000}
                        value={draftMeaning}
                        onChange={(e) => setDraftMeaning(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="directory-card__edit-actions">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() => void saveEdit(item.KeywordID)}
                    >
                      ذخیره
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setEditingId(null)}
                    >
                      انصراف
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="directory-card__top">
                  <div className="directory-card__main">
                    <div className="directory-card__title-row">
                      <h2 className="directory-card__name">{item.Term}</h2>
                      <BookCountBadge
                        count={item.BookCount}
                        label={messages.libraryBookCount}
                      />
                    </div>
                    {item.NameEn ? (
                      <p className="directory-card__alt-names" lang="en" dir="ltr">
                        {item.NameEn}
                      </p>
                    ) : null}
                    {item.Meaning ? (
                      <p className="directory-card__notes">{item.Meaning}</p>
                    ) : null}
                    <div className="directory-card__meta">
                      <button
                        type="button"
                        className="directory-card__text-btn"
                        disabled={busy}
                        onClick={() => {
                          setEditingId(item.KeywordID);
                          setDraftTerm(item.Term);
                          setDraftMeaning(item.Meaning);
                          setDraftNameEn(item.NameEn);
                          setError(null);
                        }}
                      >
                        <Pencil size={14} />
                        ویرایش
                      </button>
                      <button
                        type="button"
                        className="directory-card__text-btn is-danger"
                        disabled={busy}
                        onClick={() => void remove(item.KeywordID)}
                      >
                        <Trash2 size={14} />
                        حذف
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
