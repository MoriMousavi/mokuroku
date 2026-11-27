"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import type {
  BookStudyView,
  ContentEntryView,
  StudyKind,
  StudyLinkView,
} from "@/lib/book-study";
import type { Messages } from "@/lib/i18n";
import { STRUCTURE_KINDS, faDigits, studyLabel } from "@/lib/catalogs/study-catalogs";

export type StudyCall = (body: Record<string, unknown>) => Promise<boolean>;

export type StudyTree = {
  byID: Map<string, ContentEntryView>;
  childrenOf: (id: string | null) => ContentEntryView[];
  /** Depth-first order with depth, for pickers and outlines. */
  flat: Array<{ entry: ContentEntryView; depth: number }>;
  path: (id: string) => ContentEntryView[];
  descendants: (id: string) => Set<string>;
};

export function buildStudyTree(entries: ContentEntryView[]): StudyTree {
  const byID = new Map(entries.map((e) => [e.BookContentEntryID, e]));
  const kids = new Map<string, ContentEntryView[]>();
  for (const e of entries) {
    const parent = e.ParentEntryID && byID.has(e.ParentEntryID) ? e.ParentEntryID : "";
    const list = kids.get(parent) ?? [];
    list.push(e);
    kids.set(parent, list);
  }
  for (const list of kids.values()) list.sort((a, b) => a.SortOrder - b.SortOrder);
  const childrenOf = (id: string | null) => kids.get(id ?? "") ?? [];
  const flat: StudyTree["flat"] = [];
  const seen = new Set<string>();
  const walk = (id: string | null, depth: number) => {
    for (const e of childrenOf(id)) {
      if (seen.has(e.BookContentEntryID)) continue;
      seen.add(e.BookContentEntryID);
      flat.push({ entry: e, depth });
      walk(e.BookContentEntryID, depth + 1);
    }
  };
  walk(null, 0);
  const path = (id: string) => {
    const out: ContentEntryView[] = [];
    let cursor = byID.get(id);
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor.BookContentEntryID)) {
      guard.add(cursor.BookContentEntryID);
      out.unshift(cursor);
      cursor = cursor.ParentEntryID ? byID.get(cursor.ParentEntryID) : undefined;
    }
    return out;
  };
  const descendants = (id: string) => {
    const out = new Set<string>();
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const c of childrenOf(cur)) {
        if (out.has(c.BookContentEntryID)) continue;
        out.add(c.BookContentEntryID);
        stack.push(c.BookContentEntryID);
      }
    }
    return out;
  };
  return { byID, childrenOf, flat, path, descendants };
}

export function nodeLabel(entry: ContentEntryView): string {
  const kind = studyLabel(STRUCTURE_KINDS, entry.EntryType);
  const num = entry.ChapterNumber ? ` ${faDigits(entry.ChapterNumber)}` : "";
  return kind && (num || entry.EntryType === "chapter")
    ? `${kind}${num}: ${entry.Title}`
    : entry.Title;
}

/** Options for a node picker, indented by depth. */
export function nodeOptions(
  tree: StudyTree,
  exclude: Set<string> = new Set(),
): SearchableSelectOption[] {
  return tree.flat
    .filter(({ entry }) => !exclude.has(entry.BookContentEntryID))
    .map(({ entry, depth }) => ({
      value: entry.BookContentEntryID,
      label: `${"— ".repeat(depth)}${nodeLabel(entry)}`,
    }));
}

/** Items linked to (kind,id) in either direction. */
export function linkedIDs(
  links: StudyLinkView[],
  kind: StudyKind,
  id: string,
  otherKind: StudyKind,
): string[] {
  const out = new Set<string>();
  for (const l of links) {
    if (l.SourceKind === kind && l.SourceID === id && l.TargetKind === otherKind) {
      out.add(l.TargetID);
    } else if (l.TargetKind === kind && l.TargetID === id && l.SourceKind === otherKind) {
      out.add(l.SourceID);
    }
  }
  return [...out];
}

/** Outgoing links only — what an edit form owns and may replace. */
export function outgoingIDs(
  links: StudyLinkView[],
  kind: StudyKind,
  id: string,
  targetKind: StudyKind,
): string[] {
  return links
    .filter(
      (l) => l.SourceKind === kind && l.SourceID === id && l.TargetKind === targetKind,
    )
    .map((l) => l.TargetID);
}

export function emptyStudy(): BookStudyView {
  return { entries: [], notes: [], quotes: [], characters: [], links: [] };
}

export function StudySection({
  title,
  count,
  defaultOpen = false,
  children,
  id,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
  id?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="study-section" id={id}>
      <button
        type="button"
        className="study-section__toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="study-section__title">{title}</span>
        {count !== undefined && count > 0 ? (
          <span className="study-section__count">{count.toLocaleString("fa-IR")}</span>
        ) : null}
        <span className="study-section__chev" aria-hidden>
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>
      {open ? <div className="study-section__body">{children}</div> : null}
    </section>
  );
}

export function RowActions({
  messages,
  onEdit,
  onDelete,
  onUp,
  onDown,
  busy,
  extra,
}: {
  messages: Messages;
  onEdit: () => void;
  onDelete: () => void;
  onUp?: () => void;
  onDown?: () => void;
  busy: boolean;
  extra?: React.ReactNode;
}) {
  return (
    <div className="study-actions">
      {extra}
      {onUp ? (
        <button
          type="button"
          className="study-icon-btn"
          aria-label={messages.studyMoveUp}
          title={messages.studyMoveUp}
          disabled={busy}
          onClick={onUp}
        >
          <ArrowUp size={15} />
        </button>
      ) : null}
      {onDown ? (
        <button
          type="button"
          className="study-icon-btn"
          aria-label={messages.studyMoveDown}
          title={messages.studyMoveDown}
          disabled={busy}
          onClick={onDown}
        >
          <ArrowDown size={15} />
        </button>
      ) : null}
      <button
        type="button"
        className="study-icon-btn"
        aria-label={messages.studyEdit}
        title={messages.studyEdit}
        disabled={busy}
        onClick={onEdit}
      >
        <Pencil size={15} />
      </button>
      <button
        type="button"
        className="study-icon-btn study-icon-btn--danger"
        aria-label={messages.studyDelete}
        title={messages.studyDelete}
        disabled={busy}
        onClick={onDelete}
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}

export function FormButtons({
  messages,
  busy,
  disabled,
  onSave,
  onCancel,
  saveLabel,
}: {
  messages: Messages;
  busy: boolean;
  disabled?: boolean;
  onSave: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  return (
    <div className="study-form__buttons">
      <Button type="button" size="sm" disabled={busy || disabled} onClick={onSave}>
        {saveLabel ?? messages.studySave}
      </Button>
      {onCancel ? (
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onCancel}>
          {messages.studyCancel}
        </Button>
      ) : null}
    </div>
  );
}

/** Chips + searchable picker over a fixed option list (no free text). */
export function LinkPicker({
  values,
  options,
  onChange,
  messages,
  disabled,
}: {
  values: string[];
  options: SearchableSelectOption[];
  onChange: (next: string[]) => void;
  messages: Messages;
  disabled?: boolean;
}) {
  const labelOf = (v: string) =>
    (options.find((o) => o.value === v)?.label ?? "").replace(/^(— )+/, "");
  const remaining = options.filter((o) => !values.includes(o.value));
  const shown = values.filter((v) => options.some((o) => o.value === v));
  return (
    <div className="multi-select" dir="rtl">
      {shown.length ? (
        <ul className="multi-select__chips">
          {shown.map((v) => (
            <li key={v} className="multi-select__chip">
              <span>{labelOf(v)}</span>
              <button
                type="button"
                aria-label={`${messages.studyDelete} ${labelOf(v)}`}
                disabled={disabled}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {remaining.length ? (
        <SearchableSelect
          value=""
          options={remaining}
          placeholder={messages.studyPickPlaceholder}
          searchPlaceholder={messages.studyPickSearch}
          emptyLabel={messages.studyPickEmpty}
          onChange={(v) => {
            if (v && !values.includes(v)) onChange([...values, v]);
          }}
        />
      ) : null}
    </div>
  );
}

export function PageRangeFields({
  from,
  to,
  onChange,
  messages,
}: {
  from: string;
  to: string;
  onChange: (next: { from: string; to: string }) => void;
  messages: Messages;
}) {
  return (
    <div className="study-form__row study-form__row--pages">
      <div className="study-field">
        <Label>{messages.studyPageFrom}</Label>
        <Input
          value={from}
          maxLength={20}
          inputMode="numeric"
          onChange={(e) => onChange({ from: e.target.value, to })}
        />
      </div>
      <div className="study-field">
        <Label>{messages.studyPageTo}</Label>
        <Input
          value={to}
          maxLength={20}
          inputMode="numeric"
          onChange={(e) => onChange({ from, to: e.target.value })}
        />
      </div>
    </div>
  );
}
