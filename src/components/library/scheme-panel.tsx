"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { MoreHorizontal, Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SHELF_SCHEME_KINDS } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";
import { DEFAULT_SHELF_NAME } from "@/lib/library-defaults";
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
  const [activeID, setActiveID] = useState(initialSchemeID);
  const [schemeList, setSchemeList] = useState(schemes);
  const [shelvesByScheme, setShelvesByScheme] = useState<
    Record<string, SchemePanelShelf[]>
  >(() => ({ [initialSchemeID]: initialShelves }));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [mutating, setMutating] = useState(false);
  const busy = pending || mutating;

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] =
    useState<(typeof SHELF_SCHEME_KINDS)[number]>("custom");
  const [makeDefault, setMakeDefault] = useState(false);

  const [schemeRename, setSchemeRename] = useState("");
  const [editingScheme, setEditingScheme] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const [newShelfName, setNewShelfName] = useState("");
  const [editingShelfID, setEditingShelfID] = useState<string | null>(null);
  const [shelfRename, setShelfRename] = useState("");
  const shelfInputRef = useRef<HTMLInputElement>(null);
  const loadingSchemes = useRef(new Set<string>());

  const active = useMemo(
    () => schemeList.find((s) => s.ShelfSchemeID === activeID) ?? schemeList[0],
    [schemeList, activeID],
  );

  const schemeNames = useMemo(
    () => new Set(schemeList.map((s) => s.Name.trim())),
    [schemeList],
  );

  // Never show layout/scheme titles inside the shelf rail.
  const shelves = (
    active ? (shelvesByScheme[active.ShelfSchemeID] ?? []) : []
  ).filter((shelf) => !schemeNames.has(shelf.Name.trim()));

  function setSchemeShelves(schemeID: string, next: SchemePanelShelf[]) {
    setShelvesByScheme((prev) => ({ ...prev, [schemeID]: next }));
  }

  async function loadShelves(schemeID: string, force = false) {
    if (!force && shelvesByScheme[schemeID]) return shelvesByScheme[schemeID];
    if (loadingSchemes.current.has(schemeID)) return;
    loadingSchemes.current.add(schemeID);
    try {
      const res = await fetch(`/api/schemes/${schemeID}/shelves`);
      const data = (await res.json()) as {
        shelves?: SchemePanelShelf[];
      };
      if (res.ok && data.shelves) {
        setSchemeShelves(schemeID, data.shelves);
        return data.shelves;
      }
    } finally {
      loadingSchemes.current.delete(schemeID);
    }
    return shelvesByScheme[schemeID] ?? [];
  }

  function selectScheme(id: string) {
    if (id === activeID) return;
    setError(null);
    setEditingScheme(false);
    setEditingShelfID(null);
    setMenuOpen(false);
    setActiveID(id);
    startTransition(() => {
      void loadShelves(id);
    });
  }

  async function createScheme() {
    setError(null);
    const schemeName = newName.trim();
    if (!schemeName) {
      setError(messages.schemeNameRequired);
      return;
    }
    setMutating(true);
    try {
      const res = await fetch(`/api/libraries/${libraryID}/schemes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: schemeName,
          schemeKind: newKind,
          makeDefault,
          // Always a real shelf seed — never reuse the scheme/layout name.
          initialShelfName: DEFAULT_SHELF_NAME,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        scheme?: SchemePanelScheme;
        shelf?: SchemePanelShelf;
      };
      if (!res.ok || !data.scheme) {
        setError(
          data.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.schemeCreateError,
        );
        return;
      }

      const scheme = {
        ...data.scheme,
        IsDefault: !!data.scheme.IsDefault,
      };
      // Schemes live only in the tab list — never append to shelves.
      setSchemeList((prev) => {
        const cleared = makeDefault
          ? prev.map((s) => ({ ...s, IsDefault: false }))
          : prev;
        return [...cleared, scheme];
      });

      const seedShelf =
        data.shelf && data.shelf.Name !== schemeName
          ? { ShelfID: data.shelf.ShelfID, Name: data.shelf.Name }
          : data.shelf
            ? { ShelfID: data.shelf.ShelfID, Name: DEFAULT_SHELF_NAME }
            : { ShelfID: `seed-${scheme.ShelfSchemeID}`, Name: DEFAULT_SHELF_NAME };

      setShelvesByScheme((prev) => ({
        ...prev,
        [scheme.ShelfSchemeID]: [seedShelf],
      }));
      setActiveID(scheme.ShelfSchemeID);
      setShowCreate(false);
      setNewName("");
      setMakeDefault(false);
      setEditingShelfID(null);
      setNewShelfName("");
    } finally {
      setMutating(false);
    }
  }

  async function saveSchemeRename() {
    if (!active) return;
    setError(null);
    if (!schemeRename.trim()) {
      setError(messages.schemeNameRequired);
      return;
    }
    const previous = active.Name;
    const nextName = schemeRename.trim();
    setSchemeList((prev) =>
      prev.map((s) =>
        s.ShelfSchemeID === active.ShelfSchemeID
          ? { ...s, Name: nextName }
          : s,
      ),
    );
    setEditingScheme(false);
    setMutating(true);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName }),
      });
      if (!res.ok) {
        setSchemeList((prev) =>
          prev.map((s) =>
            s.ShelfSchemeID === active.ShelfSchemeID
              ? { ...s, Name: previous }
              : s,
          ),
        );
        setError(messages.schemeCreateError);
      }
    } finally {
      setMutating(false);
    }
  }

  async function makeSchemeDefault() {
    if (!active || active.IsDefault) return;
    setError(null);
    setMenuOpen(false);
    const schemeID = active.ShelfSchemeID;
    setSchemeList((prev) =>
      prev.map((s) => ({
        ...s,
        IsDefault: s.ShelfSchemeID === schemeID,
      })),
    );
    setMutating(true);
    try {
      const res = await fetch(`/api/schemes/${schemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ makeDefault: true }),
      });
      if (!res.ok) {
        setError(messages.schemeCreateError);
        setSchemeList((prev) =>
          prev.map((s) => ({
            ...s,
            IsDefault: s.ShelfSchemeID === activeID ? false : s.IsDefault,
          })),
        );
      }
    } finally {
      setMutating(false);
    }
  }

  async function addShelf() {
    if (!active) return;
    setError(null);
    const name = newShelfName.trim();
    if (!name) {
      setError(messages.shelfNameRequired);
      shelfInputRef.current?.focus();
      return;
    }

    const schemeID = active.ShelfSchemeID;
    const tempID = `temp-${Date.now()}`;
    const optimistic: SchemePanelShelf = { ShelfID: tempID, Name: name };
    const previous = shelvesByScheme[schemeID] ?? [];

    setSchemeShelves(schemeID, [...previous, optimistic]);
    setNewShelfName("");
    setMutating(true);

    try {
      const res = await fetch(`/api/schemes/${schemeID}/shelves`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await res.json()) as {
        error?: string;
        shelf?: SchemePanelShelf;
      };
      if (!res.ok || !data.shelf) {
        setSchemeShelves(schemeID, previous);
        setNewShelfName(name);
        setError(
          data.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.shelfCreateError,
        );
        return;
      }
      setSchemeShelves(schemeID, [
        ...previous,
        { ShelfID: data.shelf.ShelfID, Name: data.shelf.Name },
      ]);
      requestAnimationFrame(() => shelfInputRef.current?.focus());
    } finally {
      setMutating(false);
    }
  }

  async function saveShelfRename(shelfID: string) {
    if (!active) return;
    setError(null);
    const name = shelfRename.trim();
    if (!name) {
      setError(messages.shelfNameRequired);
      return;
    }

    const schemeID = active.ShelfSchemeID;
    const previous = shelvesByScheme[schemeID] ?? [];
    setSchemeShelves(
      schemeID,
      previous.map((s) => (s.ShelfID === shelfID ? { ...s, Name: name } : s)),
    );
    setEditingShelfID(null);
    setMutating(true);

    try {
      const res = await fetch(`/api/shelves/${shelfID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        setSchemeShelves(schemeID, previous);
        setError(messages.shelfRenameError);
      }
    } finally {
      setMutating(false);
    }
  }

  if (!active) return null;

  return (
    <section className="scheme-stage" aria-label={messages.schemesLabel}>
      <p className="scheme-section-label">{messages.schemesLabel}</p>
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
              title={scheme.Name}
              className={cn(
                "scheme-segment__item",
                scheme.ShelfSchemeID === active.ShelfSchemeID && "is-active",
              )}
              disabled={busy && scheme.ShelfSchemeID !== active.ShelfSchemeID}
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
              title={messages.schemeRename}
              aria-expanded={menuOpen}
              disabled={mutating}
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
                    onClick={() => void makeSchemeDefault()}
                  >
                    {messages.schemeSetDefault}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="scheme-text-btn"
            aria-label={messages.schemeCreate}
            title={messages.schemeCreate}
            disabled={mutating}
            onClick={() => {
              setShowCreate((v) => !v);
              setMenuOpen(false);
              setError(null);
            }}
          >
            <Plus size={16} strokeWidth={2.25} />
            <span>{messages.schemeCreate}</span>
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
              <Button
                type="button"
                disabled={mutating}
                onClick={() => void createScheme()}
              >
                {mutating ? messages.schemeCreating : messages.schemeCreateSubmit}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={mutating}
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
            <Button
              type="button"
              disabled={mutating}
              onClick={() => void saveSchemeRename()}
            >
              {messages.schemeSave}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={mutating}
              onClick={() => setEditingScheme(false)}
            >
              {messages.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="shelf-rail" aria-label={messages.shelvesLabel}>
        <p className="scheme-section-label">{messages.shelvesLabel}</p>
        {shelves.map((shelf) => (
          <article
            key={shelf.ShelfID}
            className={cn(
              "shelf-board",
              shelf.ShelfID.startsWith("temp-") && "is-pending",
            )}
          >
            <div className="shelf-board__ledge" aria-hidden />
            {editingShelfID === shelf.ShelfID ? (
              <div className="shelf-board__edit">
                <Input
                  value={shelfRename}
                  onChange={(e) => setShelfRename(e.target.value)}
                  maxLength={120}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void saveShelfRename(shelf.ShelfID);
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={mutating}
                  onClick={() => void saveShelfRename(shelf.ShelfID)}
                >
                  {messages.shelfSave}
                </Button>
              </div>
            ) : (
              <div className="shelf-board__row">
                <h3 className="shelf-board__name">{shelf.Name}</h3>
                {!shelf.ShelfID.startsWith("temp-") ? (
                  <button
                    type="button"
                    className="shelf-board__action"
                    disabled={mutating}
                    onClick={() => {
                      setEditingShelfID(shelf.ShelfID);
                      setShelfRename(shelf.Name);
                    }}
                  >
                    {messages.shelfRename}
                  </button>
                ) : null}
              </div>
            )}
          </article>
        ))}

        <form
          className="shelf-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void addShelf();
          }}
        >
          <Label htmlFor="new-shelf" className="sr-only">
            {messages.shelfName}
          </Label>
          <Input
            id="new-shelf"
            ref={shelfInputRef}
            value={newShelfName}
            onChange={(e) => setNewShelfName(e.target.value)}
            maxLength={120}
            placeholder={messages.shelfName}
            disabled={mutating}
            autoComplete="off"
            aria-label={messages.shelfAdd}
          />
          <Button
            type="submit"
            size="sm"
            disabled={mutating}
            title={messages.shelfAdd}
            aria-label={messages.shelfAdd}
          >
            {mutating && newShelfName === ""
              ? messages.shelfAdding
              : messages.shelfAdd}
          </Button>
        </form>
      </div>

      {error ? (
        <p className="scheme-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
