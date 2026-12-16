"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookPlus,
  ChevronDown,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { accessLevelLabelFa } from "@/lib/access-labels";
import {
  LIBRARY_ACCESS_LEVELS,
  SHELF_SCHEME_KINDS,
  type LibraryAccessLevel,
} from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";
import { DEFAULT_SHELF_NAME } from "@/lib/library-defaults";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { schemeKindLabel } from "@/lib/scheme-labels";
import { cn } from "@/lib/utils";
import type { SchemePanelScheme } from "@/components/library/scheme-panel";

export function LibraryHeader({
  libraryID,
  name: initialName,
  accessLevel,
  isDefault,
  bookCount = 0,
  schemes,
  activeSchemeID,
  onSelectScheme,
  onSchemeCreated,
  onSchemeUpdated,
  messages,
}: {
  libraryID: string;
  name: string;
  accessLevel: string;
  isDefault: boolean;
  bookCount?: number;
  schemes: SchemePanelScheme[];
  activeSchemeID: string;
  onSelectScheme: (schemeID: string) => void;
  onSchemeCreated: (scheme: SchemePanelScheme) => void;
  onSchemeUpdated?: (scheme: SchemePanelScheme) => void;
  messages: Messages;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [draft, setDraft] = useState(initialName);
  const [access, setAccess] = useState(accessLevel);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [schemesOpen, setSchemesOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onDoc(e: PointerEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);
  const [showCreateScheme, setShowCreateScheme] = useState(false);
  const [newSchemeName, setNewSchemeName] = useState("");
  const [newSchemeKind, setNewSchemeKind] =
    useState<(typeof SHELF_SCHEME_KINDS)[number]>("custom");
  const [makeSchemeDefault, setMakeSchemeDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gridCols, setGridCols] = useState(1);
  const [gridRows, setGridRows] = useState(0);
  const [coverOnSpine, setCoverOnSpine] = useState(true);
  const [gridSaved, setGridSaved] = useState(false);

  const activeScheme =
    schemes.find((s) => s.ShelfSchemeID === activeSchemeID) ?? schemes[0];

  useEffect(() => {
    setGridCols(Math.min(6, Math.max(1, activeScheme?.GridColumns ?? 1)));
    setGridRows(Math.min(8, Math.max(0, activeScheme?.GridRows ?? 0)));
    setCoverOnSpine(activeScheme?.UseCoverImageOnSpine ?? true);
    setGridSaved(false);
  }, [
    activeScheme?.ShelfSchemeID,
    activeScheme?.GridColumns,
    activeScheme?.GridRows,
    activeScheme?.UseCoverImageOnSpine,
  ]);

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

  async function saveAccess(next: LibraryAccessLevel) {
    if (next === access) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/libraries/${libraryID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessLevel: next }),
      });
      if (!res.ok) {
        setError(messages.settingsAccessError);
        return;
      }
      setAccess(next);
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

  async function deleteLibrary() {
    if (!window.confirm(messages.libraryDeleteConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/libraries/${libraryID}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(
          data.error === "last_library"
            ? messages.libraryDeleteLast
            : messages.libraryDeleteError,
        );
        return;
      }
      setShowSettings(false);
      router.push("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function saveGrid() {
    if (!activeScheme) return;
    setBusy(true);
    setError(null);
    setGridSaved(false);
    try {
      const res = await fetch(`/api/schemes/${activeScheme.ShelfSchemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gridColumns: gridCols,
          gridRows,
          useCoverImageOnSpine: coverOnSpine,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        scheme?: SchemePanelScheme;
      };
      if (!res.ok || !data.scheme) {
        setError(messages.schemeCreateError);
        return;
      }
      onSchemeUpdated?.({
        ...data.scheme,
        IsDefault: !!data.scheme.IsDefault,
        GridColumns: data.scheme.GridColumns ?? gridCols,
        GridRows: data.scheme.GridRows ?? gridRows,
        UseCoverImageOnSpine:
          data.scheme.UseCoverImageOnSpine ?? coverOnSpine,
      });
      setGridSaved(true);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function createScheme() {
    setError(null);
    const schemeName = newSchemeName.trim();
    if (!schemeName) {
      setError(messages.schemeNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/libraries/${libraryID}/schemes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: schemeName,
          schemeKind: newSchemeKind,
          makeDefault: makeSchemeDefault,
          initialShelfName: DEFAULT_SHELF_NAME,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        scheme?: SchemePanelScheme;
      };
      if (!res.ok || !data.scheme) {
        setError(
          data.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.schemeCreateError,
        );
        return;
      }
      const scheme: SchemePanelScheme = {
        ...data.scheme,
        IsDefault: !!data.scheme.IsDefault,
        GridColumns: data.scheme.GridColumns ?? 1,
        GridRows: data.scheme.GridRows ?? 0,
        UseCoverImageOnSpine: data.scheme.UseCoverImageOnSpine ?? true,
      };
      onSchemeCreated(scheme);
      setShowCreateScheme(false);
      setNewSchemeName("");
      setMakeSchemeDefault(false);
      setMenuOpen(false);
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
          <div className="library-hero__title-wrap">
            <div className="library-hero__title-row">
              <h1 className="library-hero__title">{name}</h1>
              <BookCountBadge
                count={bookCount}
                label={messages.libraryBookCount}
              />
              {activeScheme ? (
                <span className="library-hero__scheme-tag">
                  {activeScheme.Name}
                </span>
              ) : null}
            </div>
          </div>
        )}

        <div className="library-hero__menu" ref={menuRef}>
          <button
            type="button"
            className="scheme-icon-btn"
            aria-label={messages.libraryMenu}
            aria-expanded={menuOpen}
            disabled={busy}
            onClick={() => {
              setMenuOpen((v) => !v);
              setSchemesOpen(false);
              setShowCreateScheme(false);
            }}
          >
            <MoreHorizontal size={18} strokeWidth={2} />
          </button>
          {menuOpen ? (
            <div className="scheme-menu__pop library-hero__pop" role="menu">
              <Link
                href={`/books/new?libraryId=${encodeURIComponent(libraryID)}&schemeId=${encodeURIComponent(activeSchemeID)}`}
                role="menuitem"
                className="library-menu__settings"
                onClick={() => setMenuOpen(false)}
              >
                <BookPlus size={14} strokeWidth={2} aria-hidden />
                <span>{messages.addBook}</span>
              </Link>
              <button
                type="button"
                role="menuitem"
                className="library-menu__settings library-menu__toggle"
                aria-expanded={schemesOpen}
                onClick={() => setSchemesOpen((v) => !v)}
              >
                <LayoutGrid size={14} strokeWidth={2} aria-hidden />
                <span>{messages.schemesLabel}</span>
                <ChevronDown
                  size={14}
                  strokeWidth={2}
                  aria-hidden
                  className={cn("library-menu__chevron", schemesOpen && "is-open")}
                />
              </button>
              {schemesOpen ? (
                <div className="library-menu__sub">
                  {schemes.map((scheme) => (
                    <button
                      key={scheme.ShelfSchemeID}
                      type="button"
                      role="menuitem"
                      className={cn(
                        scheme.ShelfSchemeID === activeSchemeID && "is-active",
                      )}
                      onClick={() => {
                        onSelectScheme(scheme.ShelfSchemeID);
                        setMenuOpen(false);
                      }}
                    >
                      <span className="library-menu__scheme-name">{scheme.Name}</span>
                      {scheme.IsDefault ? (
                        <small className="library-menu__default">
                          {messages.defaultBadge}
                        </small>
                      ) : null}
                    </button>
                  ))}
                  <button
                    type="button"
                    role="menuitem"
                    className="library-menu__new"
                    onClick={() => {
                      setShowCreateScheme(true);
                      setShowSettings(false);
                      setMenuOpen(false);
                    }}
                  >
                    <Plus size={13} strokeWidth={2} aria-hidden />
                    {messages.schemeCreate}
                  </button>
                </div>
              ) : null}
              <button
                type="button"
                role="menuitem"
                className="library-menu__settings"
                onClick={() => {
                  setDraft(name);
                  setShowSettings(true);
                  setShowCreateScheme(false);
                  setMenuOpen(false);
                }}
              >
                <Settings size={14} strokeWidth={2} aria-hidden />
                <span>{messages.navSettings}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {showSettings ? (
        <div className="scheme-sheet library-settings">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="library-name-edit">{messages.libraryName}</Label>
              <div className="library-settings__row">
                <Input
                  id="library-name-edit"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={120}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void saveRename();
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || draft.trim() === name}
                  onClick={() => void saveRename()}
                >
                  {messages.librarySave}
                </Button>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="library-access-edit">{messages.libraryPrivacy}</Label>
              <select
                id="library-access-edit"
                className="scheme-select"
                value={access}
                disabled={busy}
                onChange={(e) =>
                  void saveAccess(e.target.value as LibraryAccessLevel)
                }
              >
                {LIBRARY_ACCESS_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {accessLevelLabelFa(level)}
                  </option>
                ))}
              </select>
            </div>
            {activeScheme ? (
              <div className="flex flex-col gap-2">
                <Label>{messages.shelfGridLabel}</Label>
                <p className="settings-card__meta">
                  {messages.settingsGridHint} — {activeScheme.Name}
                </p>
                <div className="settings-grid-fields">
                  <label className="settings-field">
                    <Label htmlFor="library-grid-cols">
                      {messages.shelfGridCols}
                    </Label>
                    <select
                      id="library-grid-cols"
                      className="scheme-select"
                      value={gridCols}
                      disabled={busy}
                      onChange={(e) => {
                        setGridCols(Number(e.target.value));
                        setGridSaved(false);
                      }}
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="settings-field">
                    <Label htmlFor="library-grid-rows">
                      {messages.shelfGridRows}
                    </Label>
                    <select
                      id="library-grid-rows"
                      className="scheme-select"
                      value={gridRows}
                      disabled={busy}
                      onChange={(e) => {
                        setGridRows(Number(e.target.value));
                        setGridSaved(false);
                      }}
                    >
                      <option value={0}>{messages.shelfGridRowsAuto}</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div
                  className="settings-field settings-field--checkbox"
                  dir="rtl"
                >
                  <span className="flex items-center gap-2 text-sm">
                    <input
                      id="library-spine-cover"
                      type="checkbox"
                      checked={coverOnSpine}
                      disabled={busy}
                      onChange={(e) => {
                        setCoverOnSpine(e.target.checked);
                        setGridSaved(false);
                      }}
                    />
                    <Label htmlFor="library-spine-cover">
                      {messages.spineCoverImageLabel}
                    </Label>
                  </span>
                  <span className="settings-card__meta">
                    {messages.spineCoverImageHint}
                  </span>
                </div>
                <div className="library-settings__row">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void saveGrid()}
                  >
                    {busy ? messages.settingsSaving : messages.settingsSave}
                  </Button>
                  {gridSaved ? (
                    <span className="settings-saved">{messages.settingsSaved}</span>
                  ) : null}
                </div>
              </div>
            ) : null}
            {!isDefault ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void makeDefault()}
              >
                {messages.librarySetDefault}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void deleteLibrary()}
            >
              {messages.libraryDelete}
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowSettings(false)}
              >
                {messages.cancel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {showCreateScheme ? (
        <div className="scheme-sheet">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="scheme-name-quick">{messages.schemeName}</Label>
              <Input
                id="scheme-name-quick"
                value={newSchemeName}
                onChange={(e) => setNewSchemeName(e.target.value)}
                maxLength={120}
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="scheme-kind-quick">{messages.schemeKind}</Label>
              <select
                id="scheme-kind-quick"
                className="scheme-select"
                value={newSchemeKind}
                onChange={(e) =>
                  setNewSchemeKind(
                    e.target.value as (typeof SHELF_SCHEME_KINDS)[number],
                  )
                }
              >
                {SHELF_SCHEME_KINDS.filter((k) => !k.endsWith("_auto")).map((kind) => (
                  <option key={kind} value={kind}>
                    {schemeKindLabel(kind, messages)}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={makeSchemeDefault}
                onChange={(e) => setMakeSchemeDefault(e.target.checked)}
              />
              {messages.schemeSetDefault}
            </label>
            <div className="flex gap-2">
              <Button
                type="button"
                disabled={busy}
                onClick={() => void createScheme()}
              >
                {busy ? messages.schemeCreating : messages.schemeCreateSubmit}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setShowCreateScheme(false)}
              >
                {messages.cancel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="scheme-error" role="alert">
          {error}
        </p>
      ) : null}
    </header>
  );
}
