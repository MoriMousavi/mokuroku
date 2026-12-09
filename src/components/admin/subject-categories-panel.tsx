"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import type { Messages } from "@/lib/i18n";

type CategoryRow = {
  CategoryID: string;
  Title: string;
  Description: string;
  ParentCategoryID: string | null;
  IsActive: boolean;
  SortOrder: number;
  BookCount?: number;
  children?: CategoryRow[];
  Children?: CategoryRow[];
};

export function SubjectCategoriesPanel({ messages }: { messages: Messages }) {
  const [tree, setTree] = useState<CategoryRow[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newMainTitle, setNewMainTitle] = useState("");
  const [newMainDesc, setNewMainDesc] = useState("");
  const [newSubParent, setNewSubParent] = useState("");
  const [newSubTitle, setNewSubTitle] = useState("");
  const [newSubDesc, setNewSubDesc] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/categories?tree=1&activeOnly=0&counts=1");
    const data = (await res.json()) as { categories?: CategoryRow[] };
    if (res.ok) setTree(data.categories ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const mainOptions: SearchableSelectOption[] = useMemo(
    () =>
      tree.map((c) => ({
        value: c.CategoryID,
        label: c.Title,
      })),
    [tree],
  );

  async function createMain() {
    const title = newMainTitle.trim();
    if (!title) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: newMainDesc.trim(),
          parentCategoryID: null,
        }),
      });
      if (!res.ok) {
        setError(messages.categorySaveError);
        return;
      }
      setNewMainTitle("");
      setNewMainDesc("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function createSub() {
    const title = newSubTitle.trim();
    if (!title || !newSubParent) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: newSubDesc.trim(),
          parentCategoryID: newSubParent,
        }),
      });
      if (!res.ok) {
        setError(messages.categorySaveError);
        return;
      }
      setNewSubTitle("");
      setNewSubDesc("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="subject-admin" dir="rtl">
      <p className="settings-card__body">{messages.categoryAdminHint}</p>
      {error ? <p className="settings-card__error">{error}</p> : null}

      <section className="settings-card" aria-labelledby="add-main-cat">
        <h2 id="add-main-cat" className="settings-card__title">
          {messages.categoryAddMain}
        </h2>
        <div className="subject-admin__form">
          <div>
            <Label htmlFor="new-main-title">{messages.categoryTitle}</Label>
            <Input
              id="new-main-title"
              value={newMainTitle}
              onChange={(e) => setNewMainTitle(e.target.value)}
              disabled={busy}
            />
          </div>
          <div>
            <Label htmlFor="new-main-desc">{messages.categoryDescription}</Label>
            <Input
              id="new-main-desc"
              value={newMainDesc}
              onChange={(e) => setNewMainDesc(e.target.value)}
              disabled={busy}
            />
          </div>
          <Button type="button" onClick={() => void createMain()} disabled={busy}>
            <Plus aria-hidden size={16} />
            {messages.categoryAddMain}
          </Button>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="add-sub-cat">
        <h2 id="add-sub-cat" className="settings-card__title">
          {messages.categoryAddSub}
        </h2>
        <div className="subject-admin__form">
          <div>
            <Label>{messages.bookPrimaryCategory}</Label>
            <SearchableSelect
              value={newSubParent}
              options={mainOptions}
              onChange={setNewSubParent}
              disabled={busy}
              placeholder={messages.categoryMainPlaceholder}
              searchPlaceholder={messages.categorySearchPlaceholder}
              emptyLabel={messages.categoryEmpty}
            />
          </div>
          <div>
            <Label htmlFor="new-sub-title">{messages.categoryTitle}</Label>
            <Input
              id="new-sub-title"
              value={newSubTitle}
              onChange={(e) => setNewSubTitle(e.target.value)}
              disabled={busy}
            />
          </div>
          <div>
            <Label htmlFor="new-sub-desc">{messages.categoryDescription}</Label>
            <Input
              id="new-sub-desc"
              value={newSubDesc}
              onChange={(e) => setNewSubDesc(e.target.value)}
              disabled={busy}
            />
          </div>
          <Button type="button" onClick={() => void createSub()} disabled={busy}>
            <Plus aria-hidden size={16} />
            {messages.categoryAddSub}
          </Button>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="cat-list">
        <h2 id="cat-list" className="settings-card__title">
          {messages.categoryListTitle}
        </h2>
        <ul className="subject-admin__list">
          {tree.map((main) => {
            const kids = main.children ?? main.Children ?? [];
            const open = openId === main.CategoryID;
            return (
              <li key={main.CategoryID} className="subject-admin__main">
                <button
                  type="button"
                  className="subject-admin__main-toggle"
                  onClick={() =>
                    setOpenId(open ? null : main.CategoryID)
                  }
                >
                  <span className="subject-admin__main-label">
                    <span className="subject-admin__main-title">
                      {main.Title}
                      {!main.IsActive ? (
                        <span className="subject-admin__badge">
                          {messages.categoryInactive}
                        </span>
                      ) : null}
                    </span>
                    <BookCountBadge
                      count={main.BookCount ?? 0}
                      label={messages.shelfBookCount}
                    />
                  </span>
                  {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
                <CategoryEditor
                  messages={messages}
                  category={main}
                  mains={tree}
                  onSaved={load}
                />
                {open ? (
                  <ul className="subject-admin__subs">
                    {kids.map((sub) => (
                      <li key={sub.CategoryID}>
                        <CategoryEditor
                          messages={messages}
                          category={sub}
                          mains={tree}
                          onSaved={load}
                          allowMove
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="subject-admin__sub-count">
                    {messages.categorySubCount.replace(
                      "{count}",
                      String(kids.length),
                    )}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function CategoryEditor({
  messages,
  category,
  mains,
  onSaved,
  allowMove = false,
}: {
  messages: Messages;
  category: CategoryRow;
  mains: CategoryRow[];
  onSaved: () => Promise<void>;
  allowMove?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(category.Title);
  const [description, setDescription] = useState(category.Description ?? "");
  const [parentID, setParentID] = useState(category.ParentCategoryID ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTitle(category.Title);
    setDescription(category.Description ?? "");
    setParentID(category.ParentCategoryID ?? "");
  }, [category]);

  const mainOptions: SearchableSelectOption[] = useMemo(
    () =>
      mains
        .filter((m) => m.CategoryID !== category.CategoryID)
        .map((m) => ({ value: m.CategoryID, label: m.Title })),
    [mains, category.CategoryID],
  );

  async function save() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim(),
      };
      if (allowMove) body.parentCategoryID = parentID || null;
      const res = await fetch(`/api/categories/${category.CategoryID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return;
      setEditing(false);
      await onSaved();
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive() {
    setBusy(true);
    try {
      await fetch(`/api/categories/${category.CategoryID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !category.IsActive }),
      });
      await onSaved();
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <div className="subject-admin__row">
        <div className="subject-admin__row-main">
          <div className="subject-admin__row-title">
            <strong>{category.Title}</strong>
            {!category.IsActive ? (
              <span className="subject-admin__badge">
                {messages.categoryInactive}
              </span>
            ) : null}
            <BookCountBadge
              count={category.BookCount ?? 0}
              label={messages.shelfBookCount}
            />
          </div>
          {category.Description ? (
            <p className="subject-admin__desc">{category.Description}</p>
          ) : null}
        </div>
        <div className="subject-admin__actions">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setEditing(true)}
            disabled={busy}
          >
            {messages.categoryEdit}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void toggleActive()}
            disabled={busy}
          >
            {category.IsActive
              ? messages.categoryDeactivate
              : messages.categoryActivate}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="subject-admin__editor">
      <div>
        <Label>{messages.categoryTitle}</Label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={busy}
        />
      </div>
      <div>
        <Label>{messages.categoryDescription}</Label>
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={busy}
        />
      </div>
      {allowMove ? (
        <div>
          <Label>{messages.categoryMoveToMain}</Label>
          <SearchableSelect
            value={parentID}
            options={mainOptions}
            onChange={setParentID}
            disabled={busy}
            placeholder={messages.categoryMainPlaceholder}
            searchPlaceholder={messages.categorySearchPlaceholder}
            emptyLabel={messages.categoryEmpty}
          />
        </div>
      ) : null}
      <div className="subject-admin__actions">
        <Button type="button" onClick={() => void save()} disabled={busy}>
          {messages.bookSave}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setEditing(false)}
          disabled={busy}
        >
          {messages.personClose}
        </Button>
      </div>
    </div>
  );
}
