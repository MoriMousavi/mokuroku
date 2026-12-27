"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CreatableSearchSelect } from "@/components/ui/creatable-search-select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { BookStudyView, ContentEntryView } from "@/lib/book-study";
import type { Messages } from "@/lib/i18n";
import {
  ELEMENT_KINDS,
  POINT_KINDS,
  STRUCTURE_KINDS,
  faDigits,
  pageRangeText,
  studyLabel,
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
  type StudyTree,
} from "@/components/study/study-shared";

type NodeDraft = {
  title: string;
  entryType: string;
  chapterNumber: string;
  pageFrom: string;
  pageTo: string;
  summary: string;
  notes: string;
  parentID: string;
  links: string[];
};

const emptyNode = (parentID = "", entryType = "chapter"): NodeDraft => ({
  title: "",
  entryType,
  chapterNumber: "",
  pageFrom: "",
  pageTo: "",
  summary: "",
  notes: "",
  parentID,
  links: [],
});

const KIND_OPTIONS = STRUCTURE_KINDS.map((k) => ({ value: k.value, label: k.labelFa }));

function nodePayload(d: NodeDraft) {
  return {
    title: d.title,
    entryType: d.entryType,
    chapterNumber: d.chapterNumber,
    pageFrom: d.pageFrom,
    pageTo: d.pageTo,
    summary: d.summary,
    notes: d.notes,
    parentID: d.parentID || null,
    links: d.links.map((id) => ({ kind: "entries", id })),
  };
}

function NodeForm({
  messages,
  draft,
  setDraft,
  tree,
  selfID,
  busy,
  onSave,
  onCancel,
  saveLabel,
}: {
  messages: Messages;
  draft: NodeDraft;
  setDraft: (d: NodeDraft) => void;
  tree: StudyTree;
  selfID?: string;
  busy: boolean;
  onSave: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  const set = (patch: Partial<NodeDraft>) => setDraft({ ...draft, ...patch });
  const exclude = useMemo(() => {
    if (!selfID) return new Set<string>();
    const d = tree.descendants(selfID);
    d.add(selfID);
    return d;
  }, [tree, selfID]);
  const parentOptions = [
    { value: "", label: messages.studyNodeRoot },
    ...nodeOptions(tree, exclude),
  ];
  const linkOptions = nodeOptions(tree, selfID ? new Set([selfID]) : new Set());
  const isWholeBook = draft.entryType === "book";
  return (
    <fieldset className="save-lock study-form study-node-form" disabled={busy}>
      <div className="study-field">
        <Label>{messages.studyNodeTitle}</Label>
        <Input
          value={draft.title}
          maxLength={200}
          onChange={(e) => set({ title: e.target.value })}
        />
      </div>
      <div className="study-form__row">
        <div className="study-field">
          <Label>{messages.studyNodeKind}</Label>
          <CreatableSearchSelect
            value={draft.entryType}
            options={KIND_OPTIONS}
            placeholder={messages.studyNodeKindHint}
            searchPlaceholder={messages.studyNodeKindHint}
            emptyLabel={messages.studyPickEmpty}
            addLabel={(q) => `«${q}»`}
            onChange={(entryType) => set({ entryType: entryType.slice(0, 40) })}
          />
        </div>
        {draft.entryType === "chapter" ? (
          <div className="study-field study-field--narrow">
            <Label>{messages.studyNodeChapter}</Label>
            <Input
              value={draft.chapterNumber}
              maxLength={20}
              inputMode="numeric"
              onChange={(e) => set({ chapterNumber: e.target.value })}
            />
          </div>
        ) : null}
      </div>
      <div className="study-field">
        <Label>{messages.studyNodeParent}</Label>
        <SearchableSelect
          value={draft.parentID}
          options={parentOptions}
          placeholder={messages.studyNodeRoot}
          searchPlaceholder={messages.studyPickSearch}
          emptyLabel={messages.studyPickEmpty}
          onChange={(parentID) => set({ parentID })}
        />
      </div>
      {!isWholeBook ? (
        <PageRangeFields
          from={draft.pageFrom}
          to={draft.pageTo}
          messages={messages}
          onChange={({ from, to }) => set({ pageFrom: from, pageTo: to })}
        />
      ) : null}
      <div className="study-field">
        <Label>{messages.studyNodeSummary}</Label>
        <textarea
          className="book-sheet__textarea"
          rows={2}
          value={draft.summary}
          maxLength={8000}
          onChange={(e) => set({ summary: e.target.value })}
        />
      </div>
      <div className="study-field">
        <Label>{messages.studyNodeDescription}</Label>
        <textarea
          className="book-sheet__textarea"
          rows={2}
          value={draft.notes}
          maxLength={8000}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </div>
      {linkOptions.length ? (
        <div className="study-field">
          <Label>{messages.studyNodeLinks}</Label>
          <LinkPicker
            values={draft.links}
            options={linkOptions}
            messages={messages}
            onChange={(links) => set({ links })}
          />
        </div>
      ) : null}
      <FormButtons
        messages={messages}
        busy={busy}
        disabled={!draft.title.trim()}
        onSave={onSave}
        onCancel={onCancel}
        saveLabel={saveLabel}
      />
    </fieldset>
  );
}

export function StructureEditor({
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
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [editID, setEditID] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<NodeDraft>(emptyNode());
  const [addParent, setAddParent] = useState<string | null>(null);
  const [addDraft, setAddDraft] = useState<NodeDraft>(emptyNode());

  const elementName = useMemo(
    () => new Map(study.characters.map((c) => [c.BookCharacterID, c])),
    [study.characters],
  );

  function startAdd(parentID: string) {
    setAddParent(parentID);
    setAddDraft(emptyNode(parentID, parentID ? "topic" : "chapter"));
    if (parentID) setOpen((o) => ({ ...o, [parentID]: true }));
  }

  async function move(siblings: ContentEntryView[], index: number, dir: -1 | 1) {
    const next = [...siblings];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j]!, next[index]!];
    await call({
      action: "reorder",
      kind: "entries",
      orderedIDs: next.map((e) => e.BookContentEntryID),
    });
  }

  const addForm = (
    <NodeForm
      messages={messages}
      draft={addDraft}
      setDraft={setAddDraft}
      tree={tree}
      busy={busy}
      saveLabel={messages.studyAdd}
      onCancel={() => setAddParent(null)}
      onSave={() =>
        void call({ action: "create", kind: "entries", item: nodePayload(addDraft) }).then(
          (ok) => {
            if (ok) setAddParent(null);
          },
        )
      }
    />
  );

  function renderNode(entry: ContentEntryView, siblings: ContentEntryView[], index: number) {
    const id = entry.BookContentEntryID;
    const children = tree.childrenOf(id);
    const isOpen = !!open[id];
    const notes = study.notes.filter((n) => n.BookContentEntryID === id);
    const quotes = study.quotes.filter((q) => q.BookContentEntryID === id);
    const elements = linkedIDs(study.links, "entries", id, "characters")
      .map((eid) => elementName.get(eid))
      .filter(Boolean);
    const related = linkedIDs(study.links, "entries", id, "entries")
      .map((nid) => tree.byID.get(nid))
      .filter(Boolean) as ContentEntryView[];
    const pages = pageRangeText(entry.PageFrom, entry.PageTo);
    const kind = studyLabel(STRUCTURE_KINDS, entry.EntryType);
    const pointCount = notes.length + quotes.length;

    return (
      <li key={id} className="study-node">
        {editID === id ? (
          <NodeForm
            messages={messages}
            draft={editDraft}
            setDraft={setEditDraft}
            tree={tree}
            selfID={id}
            busy={busy}
            onCancel={() => setEditID(null)}
            onSave={() =>
              void call({
                action: "update",
                kind: "entries",
                itemID: id,
                item: nodePayload(editDraft),
              }).then((ok) => {
                if (ok) setEditID(null);
              })
            }
          />
        ) : (
          <div className="study-node__row">
            <button
              type="button"
              className="study-node__toggle"
              aria-expanded={isOpen}
              onClick={() => setOpen((o) => ({ ...o, [id]: !o[id] }))}
            >
              <span className="study-node__chev" aria-hidden>
                {isOpen ? <ChevronDown size={15} /> : <ChevronLeft size={15} />}
              </span>
              <span className="study-node__title">
                {entry.EntryType === "chapter" && entry.ChapterNumber
                  ? `${messages.studyChapterLabel} ${faDigits(entry.ChapterNumber)}: `
                  : ""}
                {entry.Title}
              </span>
              <span className="study-node__meta">
                {kind && entry.EntryType !== "chapter" ? (
                  <span className="study-chip">{kind}</span>
                ) : null}
                {pages ? <span className="study-chip study-chip--muted">{pages}</span> : null}
                {children.length ? (
                  <span className="study-chip study-chip--muted">
                    {children.length.toLocaleString("fa-IR")} {messages.studyChildren}
                  </span>
                ) : null}
                {pointCount ? (
                  <span className="study-chip study-chip--muted">
                    {pointCount.toLocaleString("fa-IR")} {messages.studyCapturePoint}
                  </span>
                ) : null}
              </span>
            </button>
            <RowActions
              messages={messages}
              busy={busy}
              extra={
                <button
                  type="button"
                  className="study-icon-btn"
                  aria-label={messages.studyNodeAddChild}
                  title={messages.studyNodeAddChild}
                  disabled={busy}
                  onClick={() => startAdd(id)}
                >
                  <Plus size={15} />
                </button>
              }
              onUp={index > 0 ? () => void move(siblings, index, -1) : undefined}
              onDown={
                index < siblings.length - 1 ? () => void move(siblings, index, 1) : undefined
              }
              onEdit={() => {
                setEditID(id);
                setEditDraft({
                  title: entry.Title,
                  entryType: entry.EntryType,
                  chapterNumber: entry.ChapterNumber,
                  pageFrom: entry.PageFrom,
                  pageTo: entry.PageTo,
                  summary: entry.Summary,
                  notes: entry.Notes,
                  parentID: entry.ParentEntryID ?? "",
                  links: outgoingIDs(study.links, "entries", id, "entries"),
                });
              }}
              onDelete={() => {
                if (!confirmDelete()) return;
                void call({ action: "delete", kind: "entries", itemID: id });
              }}
            />
          </div>
        )}
        {isOpen && editID !== id ? (
          <div className="study-node__body">
            {entry.Summary ? <p className="study-node__summary">{entry.Summary}</p> : null}
            {entry.Notes ? <p className="study-item__text">{entry.Notes}</p> : null}
            {elements.length || related.length ? (
              <div className="study-item__chips">
                {elements.map((el) => (
                  <span key={el!.BookCharacterID} className="study-chip study-chip--element">
                    {el!.Name}
                    <small>{studyLabel(ELEMENT_KINDS, el!.ElementType)}</small>
                  </span>
                ))}
                {related.map((r) => (
                  <span key={r.BookContentEntryID} className="study-chip study-chip--link">
                    ↔ {nodeLabel(r)}
                  </span>
                ))}
              </div>
            ) : null}
            {pointCount ? (
              <ul className="study-node__points">
                {quotes.map((q) => (
                  <li key={q.BookQuoteID}>
                    <span className="study-chip">{studyLabel(POINT_KINDS, q.QuoteType)}</span>
                    <span className="study-node__point-text">{q.Title || q.Text}</span>
                  </li>
                ))}
                {notes.map((n) => (
                  <li key={n.BookNoteID}>
                    {n.NoteType ? (
                      <span className="study-chip">{studyLabel(POINT_KINDS, n.NoteType)}</span>
                    ) : null}
                    <span className="study-node__point-text">{n.Title || n.Body}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {children.length ? (
              <ol className="study-tree study-tree--nested">
                {children.map((c, i) => renderNode(c, children, i))}
              </ol>
            ) : null}
            {addParent === id ? addForm : null}
          </div>
        ) : null}
      </li>
    );
  }

  const roots = tree.childrenOf(null);
  return (
    <>
      {roots.length === 0 && addParent === null ? (
        <p className="study-empty">{messages.studyStructureEmpty}</p>
      ) : null}
      <ol className="study-tree">{roots.map((e, i) => renderNode(e, roots, i))}</ol>
      {addParent === "" ? (
        addForm
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="study-add"
          disabled={busy}
          onClick={() => startAdd("")}
        >
          <Plus size={14} /> {messages.studyNodeAdd}
        </Button>
      )}
    </>
  );
}
