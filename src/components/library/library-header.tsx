"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accessLevelLabelFa } from "@/lib/access-labels";
import type { Messages } from "@/lib/i18n";

export function LibraryHeader({
  libraryID,
  name: initialName,
  accessLevel,
  isDefault,
  messages,
}: {
  libraryID: string;
  name: string;
  accessLevel: string;
  isDefault: boolean;
  messages: Messages;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [draft, setDraft] = useState(initialName);

  useEffect(() => {
    setName(initialName);
    setDraft(initialName);
  }, [initialName, libraryID]);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveRename() {
    setError(null);
    const next = draft.trim();
    if (!next) {
      setError(messages.libraryNameRequired);
      return;
    }
    if (next === name) {
      setEditing(false);
      return;
    }
    const previous = name;
    setName(next);
    setEditing(false);
    setBusy(true);
    try {
      const res = await fetch(`/api/libraries/${libraryID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: next }),
      });
      if (!res.ok) {
        setName(previous);
        setDraft(previous);
        const data = (await res.json()) as { error?: string };
        setError(
          data.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.libraryCreateError,
        );
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function makeDefault() {
    setMenuOpen(false);
    if (isDefault) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/libraries/${libraryID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ makeDefault: true }),
      });
      if (!res.ok) {
        setError(messages.libraryCreateError);
        return;
      }
      router.push("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="library-hero">
      <div className="library-hero__row">
        {editing ? (
          <div className="library-hero__edit">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={120}
              autoFocus
              aria-label={messages.libraryRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void saveRename();
                }
                if (e.key === "Escape") {
                  setDraft(name);
                  setEditing(false);
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void saveRename()}
            >
              {messages.librarySave}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setDraft(name);
                setEditing(false);
              }}
            >
              {messages.cancel}
            </Button>
          </div>
        ) : (
          <h1 className="library-hero__title">{name}</h1>
        )}

        <div className="library-hero__menu">
          <button
            type="button"
            className="scheme-icon-btn"
            aria-label={messages.libraryRename}
            aria-expanded={menuOpen}
            disabled={busy}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <MoreHorizontal size={18} strokeWidth={2} />
          </button>
          {menuOpen ? (
            <div className="scheme-menu__pop library-hero__pop" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setEditing(true);
                  setDraft(name);
                  setMenuOpen(false);
                }}
              >
                {messages.libraryRename}
              </button>
              {!isDefault ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void makeDefault()}
                >
                  {messages.librarySetDefault}
                </button>
              ) : null}
              <p className="library-privacy-note">
                <span>{messages.libraryPrivacy}</span>
                <span>{accessLevelLabelFa(accessLevel)}</span>
              </p>
            </div>
          ) : null}
        </div>
      </div>
      {error ? (
        <p className="scheme-error" role="alert">
          {error}
        </p>
      ) : null}
    </header>
  );
}
