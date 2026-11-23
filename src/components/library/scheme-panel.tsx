"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SHELF_SCHEME_KINDS } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";
import { schemeKindLabel } from "@/lib/scheme-labels";
import { cn } from "@/lib/utils";

export type SchemePanelScheme = {
  ShelfSchemeID: string;
  Name: string;
  SchemeKind: string;
  IsDefault: boolean;
};

export type SchemePanelShelf = {
  ShelfID: string;
  Name: string;
};

export function SchemePanel({
  libraryID,
  schemes,
  initialSchemeID,
  initialShelves,
  messages,
}: {
  libraryID: string;
  schemes: SchemePanelScheme[];
  initialSchemeID: string;
  initialShelves: SchemePanelShelf[];
  messages: Messages;
}) {
  const router = useRouter();
  const [activeID, setActiveID] = useState(initialSchemeID);
  const [shelves, setShelves] = useState(initialShelves);
  const [schemeList, setSchemeList] = useState(schemes);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] =
    useState<(typeof SHELF_SCHEME_KINDS)[number]>("custom");
  const [makeDefault, setMakeDefault] = useState(false);

  const [schemeRename, setSchemeRename] = useState("");
  const [editingScheme, setEditingScheme] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const [showAddShelf, setShowAddShelf] = useState(false);
  const [newShelfName, setNewShelfName] = useState("");
  const [editingShelfID, setEditingShelfID] = useState<string | null>(null);
  const [shelfRename, setShelfRename] = useState("");

  const active = useMemo(
    () => schemeList.find((s) => s.ShelfSchemeID === activeID) ?? schemeList[0],
    [schemeList, activeID],
  );

  async function refreshSchemes(preferId?: string) {
    const res = await fetch(`/api/libraries/${libraryID}/schemes`);
    const data = (await res.json()) as {
      schemes?: Array<SchemePanelScheme & { shelves: SchemePanelShelf[] }>;
    };
    if (!res.ok || !data.schemes) return;
    setSchemeList(
      data.schemes.map((s) => ({
        ShelfSchemeID: s.ShelfSchemeID,
        Name: s.Name,
        SchemeKind: s.SchemeKind,
        IsDefault: !!s.IsDefault,
      })),
    );
    const id = preferId ?? activeID;
    const match =
      data.schemes.find((s) => s.ShelfSchemeID === id) ?? data.schemes[0];
    if (match) {
      setActiveID(match.ShelfSchemeID);
      setShelves(match.shelves ?? []);
    }
  }

  async function selectScheme(id: string) {
    setError(null);
    setActiveID(id);
    setEditingScheme(false);
    setEditingShelfID(null);
    setMenuOpen(false);
    setShowAddShelf(false);
    setBusy(true);
    try {
      await refreshSchemes(id);
    } finally {
      setBusy(false);
    }
  }

  async function createScheme() {
    setError(null);
    if (!newName.trim()) {
      setError(messages.schemeNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/libraries/${libraryID}/schemes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          schemeKind: newKind,
          makeDefault,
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
      setShowCreate(false);
      setNewName("");
      setMakeDefault(false);
      router.refresh();
      await selectScheme(data.scheme.ShelfSchemeID);
    } finally {
      setBusy(false);
    }
  }

  async function saveSchemeRename() {
    if (!active) return;
    setError(null);
    if (!schemeRename.trim()) {
      setError(messages.schemeNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: schemeRename.trim() }),
      });
      if (!res.ok) {
        setError(messages.schemeCreateError);
        return;
      }
      setEditingScheme(false);
      router.refresh();
      await refreshSchemes(active.ShelfSchemeID);
    } finally {
      setBusy(false);
    }
  }

  async function makeSchemeDefault() {
    if (!active) return;
    setError(null);
    setBusy(true);
    setMenuOpen(false);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ makeDefault: true }),
      });
      if (!res.ok) {
        setError(messages.schemeCreateError);
        return;
      }
      router.refresh();
      await refreshSchemes(active.ShelfSchemeID);
    } finally {
      setBusy(false);
    }
  }

  async function addShelf() {
    if (!active) return;
    setError(null);
    if (!newShelfName.trim()) {
      setError(messages.shelfNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}/shelves`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newShelfName.trim() }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(
          body.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.shelfCreateError,
        );
        return;
      }
      setNewShelfName("");
      setShowAddShelf(false);
      router.refresh();
      await refreshSchemes(active.ShelfSchemeID);
    } finally {
      setBusy(false);
    }
  }

  async function saveShelfRename(shelfID: string) {
    setError(null);
    if (!shelfRename.trim()) {
      setError(messages.shelfNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/shelves/${shelfID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: shelfRename.trim() }),
      });
      if (!res.ok) {
        setError(messages.shelfRenameError);
        return;
      }
      setEditingShelfID(null);
      if (active) {
        router.refresh();
        await refreshSchemes(active.ShelfSchemeID);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!active) return null;

  return (
    <section className="scheme-stage" aria-label={messages.schemesLabel}>
      <div className="scheme-toolbar">
        <div
          className="scheme-segment"
          role="tablist"
          aria-label={messages.schemesLabel}
        >
          {schemeList.map((scheme) => (
            <button
              key={scheme.ShelfSchemeID}
              type="button"
              role="tab"
              aria-selected={scheme.ShelfSchemeID === active.ShelfSchemeID}
              className={cn(
                "scheme-segment__item",
                scheme.ShelfSchemeID === active.ShelfSchemeID && "is-active",
              )}
              disabled={busy}
              onClick={() => selectScheme(scheme.ShelfSchemeID)}
            >
              {scheme.IsDefault ? (
                <Star
                  size={12}
                  strokeWidth={2}
                  className="scheme-segment__star"
                  aria-hidden
                />
              ) : null}
              <span>{scheme.Name}</span>
            </button>
          ))}
        </div>

        <div className="scheme-toolbar__actions">
          <div className="scheme-menu">
            <button
              type="button"
              className="scheme-icon-btn"
              aria-label={messages.schemeRename}
              aria-expanded={menuOpen}
              disabled={busy}
              onClick={() => {
                setMenuOpen((v) => !v);
                setShowCreate(false);
              }}
            >
              <MoreHorizontal size={18} strokeWidth={2} />
            </button>
            {menuOpen ? (
              <div className="scheme-menu__pop" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setEditingScheme(true);
                    setSchemeRename(active.Name);
                    setMenuOpen(false);
                  }}
                >
                  {messages.schemeRename}
                </button>
                {!active.IsDefault ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={makeSchemeDefault}
                  >
                    {messages.schemeSetDefault}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="scheme-icon-btn scheme-icon-btn--primary"
            aria-label={messages.schemeCreate}
            disabled={busy}
            onClick={() => {
              setShowCreate((v) => !v);
              setMenuOpen(false);
              setError(null);
            }}
          >
            <Plus size={18} strokeWidth={2.25} />
          </button>
        </div>
      </div>

      <p className="scheme-kind-line">
        {schemeKindLabel(active.SchemeKind, messages)}
      </p>

      {showCreate ? (
        <div className="scheme-sheet">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="scheme-name">{messages.schemeName}</Label>
              <Input
                id="scheme-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={120}
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="scheme-kind">{messages.schemeKind}</Label>
              <select
                id="scheme-kind"
                className="scheme-select"
                value={newKind}
                onChange={(e) =>
                  setNewKind(e.target.value as (typeof SHELF_SCHEME_KINDS)[number])
                }
              >
                {SHELF_SCHEME_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {schemeKindLabel(kind, messages)}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={makeDefault}
                onChange={(e) => setMakeDefault(e.target.checked)}
              />
              {messages.schemeSetDefault}
            </label>
            <div className="flex gap-2">
              <Button type="button" disabled={busy} onClick={createScheme}>
                {busy ? messages.schemeCreating : messages.schemeCreateSubmit}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setShowCreate(false)}
              >
                {messages.cancel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {editingScheme ? (
        <div className="scheme-sheet">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              value={schemeRename}
              onChange={(e) => setSchemeRename(e.target.value)}
              maxLength={120}
              autoFocus
            />
            <Button type="button" disabled={busy} onClick={saveSchemeRename}>
              {messages.schemeSave}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setEditingScheme(false)}
            >
              {messages.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="shelf-rail" aria-label={messages.shelvesLabel}>
        {shelves.map((shelf, index) => (
          <article
            key={shelf.ShelfID}
            className="shelf-board"
            style={{ animationDelay: `${80 + index * 60}ms` }}
          >
            <div className="shelf-board__ledge" aria-hidden />
            {editingShelfID === shelf.ShelfID ? (
              <div className="shelf-board__edit">
                <Input
                  value={shelfRename}
                  onChange={(e) => setShelfRename(e.target.value)}
                  maxLength={120}
                  autoFocus
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => saveShelfRename(shelf.ShelfID)}
                >
                  {messages.shelfSave}
                </Button>
              </div>
            ) : (
              <div className="shelf-board__row">
                <h3 className="shelf-board__name">{shelf.Name}</h3>
                <button
                  type="button"
                  className="shelf-board__action"
                  disabled={busy}
                  onClick={() => {
                    setEditingShelfID(shelf.ShelfID);
                    setShelfRename(shelf.Name);
                  }}
                >
                  {messages.shelfRename}
                </button>
              </div>
            )}
          </article>
        ))}

        {showAddShelf ? (
          <div className="shelf-board shelf-board--add">
            <Label htmlFor="new-shelf">{messages.shelfName}</Label>
            <div className="shelf-board__edit mt-2">
              <Input
                id="new-shelf"
                value={newShelfName}
                onChange={(e) => setNewShelfName(e.target.value)}
                maxLength={120}
                autoFocus
              />
              <Button type="button" size="sm" disabled={busy} onClick={addShelf}>
                {busy ? messages.shelfAdding : messages.shelfAdd}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => setShowAddShelf(false)}
              >
                {messages.cancel}
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="shelf-add-row"
            disabled={busy}
            onClick={() => {
              setShowAddShelf(true);
              setError(null);
            }}
          >
            <Plus size={16} strokeWidth={2} />
            <span>{messages.shelfAdd}</span>
          </button>
        )}
      </div>

      {error ? (
        <p className="scheme-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
