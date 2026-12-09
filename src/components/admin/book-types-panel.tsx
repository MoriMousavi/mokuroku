"use client";

import { useCallback, useEffect, useState } from "react";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BookTypeRow } from "@/lib/book-types";
import type { Messages } from "@/lib/i18n";

export function BookTypesPanel({ messages }: { messages: Messages }) {
  const [types, setTypes] = useState<BookTypeRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/book-types?admin=1");
    const data = (await res.json()) as { types?: BookTypeRow[]; error?: string };
    if (!res.ok) {
      setError(messages.bookTypesLoadError);
      return;
    }
    setTypes(data.types ?? []);
    setError(null);
  }, [messages.bookTypesLoadError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/book-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(
          data.error === "duplicate_title"
            ? messages.bookTypesDuplicate
            : messages.bookTypesSaveError,
        );
        return;
      }
      setTitle("");
      setDescription("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(id: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/book-types/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(
          data.error === "duplicate_title"
            ? messages.bookTypesDuplicate
            : messages.bookTypesSaveError,
        );
        return;
      }
      setEditingId(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function setActive(id: string, isActive: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/book-types/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      if (!res.ok) {
        setError(messages.bookTypesSaveError);
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="book-types-admin" dir="rtl">
      <p className="settings-card__hint">{messages.bookTypesHint}</p>

      <form className="book-types-admin__form settings-card" onSubmit={onCreate}>
        <h2 className="settings-card__title">{messages.bookTypesAdd}</h2>
        <div className="book-types-admin__fields">
          <div>
            <Label htmlFor="bt-title">{messages.bookTypesTitleField}</Label>
            <Input
              id="bt-title"
              value={title}
              maxLength={120}
              disabled={busy}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="bt-desc">{messages.bookTypesDescriptionField}</Label>
            <textarea
              id="bt-desc"
              className="add-book__textarea"
              rows={2}
              value={description}
              maxLength={400}
              disabled={busy}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <Button type="submit" disabled={busy || !title.trim()}>
          {messages.bookTypesAdd}
        </Button>
      </form>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <ul className="book-types-admin__list">
        {types.map((row) => (
          <li
            key={row.BookTypeID}
            className={`book-types-admin__item${!row.IsActive ? " is-inactive" : ""}`}
          >
            {editingId === row.BookTypeID ? (
              <div className="book-types-admin__edit">
                <Input
                  value={editTitle}
                  maxLength={120}
                  disabled={busy}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
                <textarea
                  className="add-book__textarea"
                  rows={2}
                  value={editDescription}
                  maxLength={400}
                  disabled={busy}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
                <div className="book-types-admin__actions">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || !editTitle.trim()}
                    onClick={() => void saveEdit(row.BookTypeID)}
                  >
                    {messages.bookTypesSave}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setEditingId(null)}
                  >
                    {messages.bookTypesCancel}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="book-types-admin__head">
                  <strong>{row.BookTypeTitle}</strong>
                  {row.IsOther ? (
                    <span className="book-types-admin__badge">
                      {messages.bookTypesOtherBadge}
                    </span>
                  ) : null}
                  {!row.IsActive ? (
                    <span className="book-types-admin__badge is-muted">
                      {messages.bookTypesInactive}
                    </span>
                  ) : null}
                  <BookCountBadge
                    count={row.SelectionCount}
                    label={messages.shelfBookCount}
                  />
                </div>
                {row.BookTypeDescription ? (
                  <p className="book-types-admin__desc">
                    {row.BookTypeDescription}
                  </p>
                ) : null}
                <div className="book-types-admin__actions">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setEditingId(row.BookTypeID);
                      setEditTitle(row.BookTypeTitle);
                      setEditDescription(row.BookTypeDescription);
                    }}
                  >
                    {messages.bookTypesEdit}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void setActive(row.BookTypeID, !row.IsActive)
                    }
                  >
                    {row.IsActive
                      ? messages.bookTypesDeactivate
                      : messages.bookTypesActivate}
                  </Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
