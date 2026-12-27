"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import type { BookStudyView } from "@/lib/book-study";
import type { Messages } from "@/lib/i18n";
import {
  POINT_KINDS,
  pageRangeText,
  pointFamily,
  studyLabel,
  type PointFamily,
} from "@/lib/catalogs/study-catalogs";
import {
  FormButtons,
  LinkPicker,
  PageRangeFields,
  RowActions,
  buildStudyTree,
  linkedIDs,
  nodeLabel,
  nodeOptions,
  outgoingIDs,
  type StudyCall,
} from "@/components/study/study-shared";
import { cn } from "@/lib/utils";

export type PointDraft = {
  type: string;
  title: string;
  text: string;
  description: string;
  pageFrom: string;
  pageTo: string;
  entryID: string;
  elements: string[];
};

export const emptyPoint = (type = "idea", entryID = ""): PointDraft => ({
  type,
  title: "",
  text: "",
  description: "",
  pageFrom: "",
  pageTo: "",
  entryID,
  elements: [],
});

/** One merged row for notes (BookNotes) and quote-like items (BookQuotes). */
export type PointRow = {
  family: PointFamily;
  id: string;
  type: string;
  title: string;
  text: string;
  description: string;
  pageFrom: string;
  pageTo: string;
  entryID: string | null;
  createdAt: string;
};

export function pointRows(study: BookStudyView): PointRow[] {
  const rows: PointRow[] = [
    ...study.notes.map((n) => ({
      family: "notes" as const,
      id: n.BookNoteID,
      type: n.NoteType,
      title: n.Title,
      text: n.Body,
      description: n.Description,
      pageFrom: n.PageFrom,
      pageTo: n.PageTo,
      entryID: n.BookContentEntryID,
      createdAt: n.CreatedDateTime,
    })),
    ...study.quotes.map((q) => ({
      family: "quotes" as const,
      id: q.BookQuoteID,
      type: q.QuoteType || "quote",
      title: q.Title,
      text: q.Text,
      description: q.PersonalNote,
      pageFrom: q.PageNumber,
      pageTo: q.PageTo,
      entryID: q.BookContentEntryID,
      createdAt: q.CreatedDateTime,
    })),
  ];
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function pointPayload(d: PointDraft) {
  const links = d.elements.map((id) => ({ kind: "characters", id }));
  if (pointFamily(d.type) === "quotes") {
    return {
      quoteType: d.type,
      title: d.title,
      text: d.text,
      personalNote: d.description,
      pageNumber: d.pageFrom,
      pageTo: d.pageTo,
      entryID: d.entryID || null,
      links,
    };
  }
  return {
    noteType: d.type,
    title: d.title,
    body: d.text,
    description: d.description,
    pageFrom: d.pageFrom,
    pageTo: d.pageTo,
    entryID: d.entryID || null,
    links,
  };
}

export function PointTypeChips({
  value,
  onChange,
}: {
  value: string;
  onChange: (type: string) => void;
}) {
  return (
    <div className="study-type-chips" role="radiogroup">
      {POINT_KINDS.map((k) => (
        <button
          key={k.value}
          type="button"
          role="radio"
          aria-checked={value === k.value}
          className={cn("study-filter__chip", value === k.value && "is-active")}
          onClick={() => onChange(k.value)}
        >
          {k.labelFa}
        </button>
      ))}
    </div>
  );
}

function PointForm({
  messages,
  draft,
  setDraft,
  nodeOpts,
  elementOpts,
  busy,
  onSave,
  onCancel,
  saveLabel,
}: {
  messages: Messages;
  draft: PointDraft;
  setDraft: (d: PointDraft) => void;
  nodeOpts: SearchableSelectOption[];
  elementOpts: SearchableSelectOption[];
  busy: boolean;
  onSave: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  const set = (patch: Partial<PointDraft>) => setDraft({ ...draft, ...patch });
  const isQuote = pointFamily(draft.type) === "quotes";
  return (
    <fieldset className="save-lock study-form" disabled={busy}>
      <PointTypeChips value={draft.type} onChange={(type) => set({ type })} />
      <Input
        value={draft.title}
        maxLength={200}
        placeholder={messages.studyPointTitle}
        aria-label={messages.studyPointTitle}
        onChange={(e) => set({ title: e.target.value })}
      />
      <textarea
        className={cn("book-sheet__textarea", isQuote && "study-quote-input")}
        rows={3}
        placeholder={messages.studyPointText}
        aria-label={messages.studyPointText}
        value={draft.text}
        maxLength={8000}
        onChange={(e) => set({ text: e.target.value })}
      />
      <textarea
        className="book-sheet__textarea"
        rows={2}
        placeholder={messages.studyPointDescription}
        aria-label={messages.studyPointDescription}
        value={draft.description}
        maxLength={4000}
        onChange={(e) => set({ description: e.target.value })}
      />
      <PageRangeFields
        from={draft.pageFrom}
        to={draft.pageTo}
        messages={messages}
        onChange={({ from, to }) => set({ pageFrom: from, pageTo: to })}
      />
      {nodeOpts.length ? (
        <div className="study-field">
          <Label>{messages.studyPointNode}</Label>
          <SearchableSelect
            value={draft.entryID}
            options={[{ value: "", label: messages.studyScopeBook }, ...nodeOpts]}
            placeholder={messages.studyScopeBook}
            searchPlaceholder={messages.studyPickSearch}
            emptyLabel={messages.studyPickEmpty}
            onChange={(entryID) => set({ entryID })}
          />
        </div>
      ) : null}
      {elementOpts.length ? (
        <div className="study-field">
          <Label>{messages.studyPointElements}</Label>
          <LinkPicker
            values={draft.elements}
            options={elementOpts}
            messages={messages}
            onChange={(elements) => set({ elements })}
          />
        </div>
      ) : null}
      <FormButtons
        messages={messages}
        busy={busy}
        disabled={isQuote ? !draft.text.trim() : !draft.text.trim() && !draft.title.trim()}
        onSave={onSave}
        onCancel={onCancel}
        saveLabel={saveLabel}
      />
    </fieldset>
  );
}

export function PointsEditor({
  messages,
  study,
  busy,
  call,
  confirmDelete,
}: {
  messages: Messages;
  study: BookStudyView;
  busy: boolean;
  call: StudyCall;
  confirmDelete: () => boolean;
}) {
  const tree = useMemo(() => buildStudyTree(study.entries), [study.entries]);
  const nodeOpts = useMemo(() => nodeOptions(tree), [tree]);
  const elementOpts = useMemo(
    () => study.characters.map((c) => ({ value: c.BookCharacterID, label: c.Name })),
    [study.characters],
  );
  const elementByID = useMemo(
    () => new Map(study.characters.map((c) => [c.BookCharacterID, c.Name])),
    [study.characters],
  );
  const rows = useMemo(() => pointRows(study), [study]);
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<PointDraft>(emptyPoint());
  const [editKey, setEditKey] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<PointDraft>(emptyPoint());

  const presentKinds = POINT_KINDS.filter((k) => rows.some((r) => r.type === k.value));
  const shown = filter ? rows.filter((r) => r.type === filter) : rows;

  async function saveEdit(row: PointRow) {
    const family = pointFamily(editDraft.type);
    const item = pointPayload(editDraft);
    if (family === row.family) {
      const ok = await call({ action: "update", kind: row.family, itemID: row.id, item });
      if (ok) setEditKey(null);
      return;
    }
    const created = await call({ action: "create", kind: family, item });
    if (!created) return;
    const removed = await call({ action: "delete", kind: row.family, itemID: row.id });
    if (removed) setEditKey(null);
  }

  return (
    <>
      {presentKinds.length > 1 ? (
        <div className="study-filter">
          <button
            type="button"
            className={cn("study-filter__chip", !filter && "is-active")}
            onClick={() => setFilter("")}
          >
            {messages.studyAllTypes}
          </button>
          {presentKinds.map((k) => (
            <button
              key={k.value}
              type="button"
              className={cn("study-filter__chip", filter === k.value && "is-active")}
              onClick={() => setFilter(k.value)}
            >
              {k.labelFa}
            </button>
          ))}
        </div>
      ) : null}
      {rows.length === 0 && !adding ? (
        <p className="study-empty">{messages.studyPointsEmpty}</p>
      ) : null}
      <ul className="study-list">
        {shown.map((row) => {
          const key = `${row.family}:${row.id}`;
          const node = row.entryID ? tree.byID.get(row.entryID) : undefined;
          const elements = linkedIDs(study.links, row.family, row.id, "characters")
            .map((id) => elementByID.get(id))
            .filter(Boolean);
          const pages = pageRangeText(row.pageFrom, row.pageTo);
          return (
            <li key={key} className="study-item">
              {editKey === key ? (
                <PointForm
                  messages={messages}
                  draft={editDraft}
                  setDraft={setEditDraft}
                  nodeOpts={nodeOpts}
                  elementOpts={elementOpts}
                  busy={busy}
                  onCancel={() => setEditKey(null)}
                  onSave={() => void saveEdit(row)}
                />
              ) : (
                <>
                  <div className="study-item__head">
                    <div className="study-item__main">
                      <div className="study-item__chips">
                        {row.type ? (
                          <span className="study-chip">{studyLabel(POINT_KINDS, row.type)}</span>
                        ) : null}
                        {pages ? (
                          <span className="study-chip study-chip--muted">{pages}</span>
                        ) : null}
                      </div>
                      {row.title ? (
                        <strong className="study-item__name">{row.title}</strong>
                      ) : null}
                    </div>
                    <RowActions
                      messages={messages}
                      busy={busy}
                      onEdit={() => {
                        setEditKey(key);
                        setEditDraft({
                          type: row.type || (row.family === "quotes" ? "quote" : "idea"),
                          title: row.title,
                          text: row.text,
                          description: row.description,
                          pageFrom: row.pageFrom,
                          pageTo: row.pageTo,
                          entryID: row.entryID ?? "",
                          elements: outgoingIDs(study.links, row.family, row.id, "characters"),
                        });
                      }}
                      onDelete={() => {
                        if (!confirmDelete()) return;
                        void call({ action: "delete", kind: row.family, itemID: row.id });
                      }}
                    />
                  </div>
                  {row.text ? (
                    row.family === "quotes" ? (
                      <blockquote className="study-quote">{row.text}</blockquote>
                    ) : (
                      <p className="study-item__text">{row.text}</p>
                    )
                  ) : null}
                  {row.description ? (
                    <p className="study-item__text study-item__text--muted">{row.description}</p>
                  ) : null}
                  {node || elements.length ? (
                    <div className="study-item__chips">
                      {node ? (
                        <span className="study-chip study-chip--link">{nodeLabel(node)}</span>
                      ) : null}
                      {elements.map((name, i) => (
                        <span key={i} className="study-chip study-chip--element">
                          {name}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {adding ? (
        <PointForm
          messages={messages}
          draft={draft}
          setDraft={setDraft}
          nodeOpts={nodeOpts}
          elementOpts={elementOpts}
          busy={busy}
          saveLabel={messages.studyPointAdd}
          onCancel={() => setAdding(false)}
          onSave={() =>
            void call({
              action: "create",
              kind: pointFamily(draft.type),
              item: pointPayload(draft),
            }).then((ok) => {
              if (ok) setDraft(emptyPoint(draft.type, draft.entryID));
            })
          }
        />
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="study-add"
          disabled={busy}
          onClick={() => setAdding(true)}
        >
          <Plus size={14} /> {messages.studyPointAdd}
        </Button>
      )}
    </>
  );
}
