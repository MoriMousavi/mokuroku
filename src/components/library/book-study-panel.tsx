"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookRating } from "@/components/ui/book-rating";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import { compareIsoDates } from "@/lib/dates/jalali";
import type { Messages } from "@/lib/i18n";
import { normalizeRating } from "@/lib/rating";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/searchable-select";
import { COUNTRIES, countryLabel } from "@/lib/catalogs/countries";
import type {
  BookCharacterView,
  BookNoteView,
  BookQuoteView,
  BookStudyView,
  ContentEntryView,
} from "@/lib/book-study";
import { cn } from "@/lib/utils";

type StudyBook = {
  BookID: string;
  ReadingStatus: string;
  ReadingStartedAt?: string;
  ReadingFinishedAt?: string;
  ReadingProgressPercent?: number;
  QueuePriority: number | null;
  PlotSummary: string;
  ReaderTakeaways: string;
  LastingImpression?: string;
  PersonalEvaluation?: string;
  UserRating: number | null;
};

type UiStatus = "unread" | "queued" | "reading" | "read" | "abandoned" | "paused";

const STATUS_ORDER: UiStatus[] = [
  "unread",
  "queued",
  "reading",
  "read",
  "abandoned",
  "paused",
];

const ENTRY_TYPES = ["chapter", "story", "topic", "act", "path", "other"] as const;
const NOTE_TYPES = [
  "idea",
  "argument",
  "tip",
  "question",
  "critique",
  "impression",
  "info",
  "other",
] as const;

function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function deriveStatus(book: StudyBook): UiStatus {
  const s = book.ReadingStatus;
  if (s === "unread") return book.QueuePriority !== null ? "queued" : "unread";
  if (s === "reading" || s === "read" || s === "abandoned" || s === "paused") {
    return s;
  }
  return "unread";
}

function statusText(status: UiStatus, m: Messages): string {
  switch (status) {
    case "unread":
      return m.studyStatusUnread;
    case "queued":
      return m.studyStatusQueued;
    case "reading":
      return m.readingStatusReading;
    case "read":
      return m.readingStatusRead;
    case "abandoned":
      return m.readingStatusAbandoned;
    case "paused":
      return m.readingStatusPaused;
  }
}

function entryTypeText(type: string, m: Messages): string {
  switch (type) {
    case "chapter":
      return m.studyEntryTypeChapter;
    case "story":
      return m.studyEntryTypeStory;
    case "topic":
      return m.studyEntryTypeTopic;
    case "act":
      return m.studyEntryTypeAct;
    case "path":
      return m.studyEntryTypePath;
    case "other":
      return m.studyEntryTypeOther;
    default:
      return "";
  }
}

function noteTypeText(type: string, m: Messages): string {
  switch (type) {
    case "idea":
      return m.studyNoteTypeIdea;
    case "argument":
      return m.studyNoteTypeArgument;
    case "tip":
      return m.studyNoteTypeTip;
    case "question":
      return m.studyNoteTypeQuestion;
    case "critique":
      return m.studyNoteTypeCritique;
    case "impression":
      return m.studyNoteTypeImpression;
    case "info":
      return m.studyNoteTypeInfo;
    case "other":
      return m.studyNoteTypeOther;
    default:
      return "";
  }
}

function StudySection({
  title,
  count,
  defaultOpen = false,
  children,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="study-section">
      <button
        type="button"
        className="study-section__toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="study-section__title">{title}</span>
        {count !== undefined && count > 0 ? (
          <span className="study-section__count">
            {count.toLocaleString("fa-IR")}
          </span>
        ) : null}
        <span className="study-section__chev" aria-hidden>
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>
      {open ? <div className="study-section__body">{children}</div> : null}
    </section>
  );
}

function RowActions({
  messages,
  onEdit,
  onDelete,
  onUp,
  onDown,
  busy,
}: {
  messages: Messages;
  onEdit: () => void;
  onDelete: () => void;
  onUp?: () => void;
  onDown?: () => void;
  busy: boolean;
}) {
  return (
    <div className="study-actions">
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

type EntryDraft = { title: string; entryType: string; summary: string; notes: string };
type NoteDraft = {
  title: string;
  body: string;
  noteType: string;
  entryID: string;
};
type QuoteDraft = { text: string; pageNumber: string; personalNote: string };

const emptyEntry: EntryDraft = { title: "", entryType: "", summary: "", notes: "" };
const emptyNote: NoteDraft = { title: "", body: "", noteType: "", entryID: "" };
const emptyQuote: QuoteDraft = { text: "", pageNumber: "", personalNote: "" };

function FormButtons({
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

function EntryForm({
  messages,
  draft,
  setDraft,
  busy,
  onSave,
  onCancel,
  saveLabel,
}: {
  messages: Messages;
  draft: EntryDraft;
  setDraft: (d: EntryDraft) => void;
  busy: boolean;
  onSave: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  return (
    <div className="study-form">
      <div className="study-form__row">
        <Input
          value={draft.title}
          maxLength={200}
          placeholder={messages.studyEntryTitle}
          aria-label={messages.studyEntryTitle}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
        <select
          className="scheme-select study-form__select"
          aria-label={messages.studyEntryType}
          value={draft.entryType}
          onChange={(e) => setDraft({ ...draft, entryType: e.target.value })}
        >
          <option value="">{messages.studyEntryTypeNone}</option>
          {ENTRY_TYPES.map((t) => (
            <option key={t} value={t}>
              {entryTypeText(t, messages)}
            </option>
          ))}
        </select>
      </div>
      <textarea
        className="book-sheet__textarea"
        rows={2}
        placeholder={messages.studyEntrySummary}
        aria-label={messages.studyEntrySummary}
        value={draft.summary}
        onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
      />
      <textarea
        className="book-sheet__textarea"
        rows={2}
        placeholder={messages.studyEntryNotes}
        aria-label={messages.studyEntryNotes}
        value={draft.notes}
        onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
      />
      <FormButtons
        messages={messages}
        busy={busy}
        disabled={!draft.title.trim()}
        onSave={onSave}
        onCancel={onCancel}
        saveLabel={saveLabel}
      />
    </div>
  );
}

function NoteForm({
  messages,
  draft,
  setDraft,
  entries,
  busy,
  onSave,
  onCancel,
  saveLabel,
}: {
  messages: Messages;
  draft: NoteDraft;
  setDraft: (d: NoteDraft) => void;
  entries: ContentEntryView[];
  busy: boolean;
  onSave: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  return (
    <div className="study-form">
      <Input
        value={draft.title}
        maxLength={200}
        placeholder={messages.studyNoteTitle}
        aria-label={messages.studyNoteTitle}
        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
      />
      <textarea
        className="book-sheet__textarea"
        rows={3}
        placeholder={messages.studyNoteBody}
        aria-label={messages.studyNoteBody}
        value={draft.body}
        onChange={(e) => setDraft({ ...draft, body: e.target.value })}
      />
      <div className="study-form__row">
        <select
          className="scheme-select study-form__select"
          aria-label={messages.studyNoteType}
          value={draft.noteType}
          onChange={(e) => setDraft({ ...draft, noteType: e.target.value })}
        >
          <option value="">{messages.studyNoteTypeNone}</option>
          {NOTE_TYPES.map((t) => (
            <option key={t} value={t}>
              {noteTypeText(t, messages)}
            </option>
          ))}
        </select>
        {entries.length > 0 ? (
          <select
            className="scheme-select study-form__select"
            aria-label={messages.studyNoteLink}
            value={draft.entryID}
            onChange={(e) => setDraft({ ...draft, entryID: e.target.value })}
          >
            <option value="">{messages.studyNoteLinkNone}</option>
            {entries.map((en) => (
              <option key={en.BookContentEntryID} value={en.BookContentEntryID}>
                {en.Title}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <FormButtons
        messages={messages}
        busy={busy}
        disabled={!draft.body.trim() && !draft.title.trim()}
        onSave={onSave}
        onCancel={onCancel}
        saveLabel={saveLabel}
      />
    </div>
  );
}

function QuoteForm({
  messages,
  draft,
  setDraft,
  busy,
  onSave,
  onCancel,
  saveLabel,
}: {
  messages: Messages;
  draft: QuoteDraft;
  setDraft: (d: QuoteDraft) => void;
  busy: boolean;
  onSave: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  return (
    <div className="study-form">
      <textarea
        className="book-sheet__textarea"
        rows={3}
        placeholder={messages.studyQuoteText}
        aria-label={messages.studyQuoteText}
        value={draft.text}
        onChange={(e) => setDraft({ ...draft, text: e.target.value })}
      />
      <div className="study-form__row">
        <Input
          value={draft.pageNumber}
          maxLength={20}
          inputMode="numeric"
          placeholder={messages.studyQuotePage}
          aria-label={messages.studyQuotePage}
          className="study-form__page"
          onChange={(e) => setDraft({ ...draft, pageNumber: e.target.value })}
        />
        <Input
          value={draft.personalNote}
          maxLength={4000}
          placeholder={messages.studyQuotePersonal}
          aria-label={messages.studyQuotePersonal}
          onChange={(e) => setDraft({ ...draft, personalNote: e.target.value })}
        />
      </div>
      <FormButtons
        messages={messages}
        busy={busy}
        disabled={!draft.text.trim()}
        onSave={onSave}
        onCancel={onCancel}
        saveLabel={saveLabel}
      />
    </div>
  );
}

type CharacterDraft = {
  name: string;
  alternateName: string;
  gender: string;
  age: string;
  nationality: string;
  residence: string;
  occupation: string;
  role: string;
  notes: string;
};

const emptyCharacter: CharacterDraft = {
  name: "",
  alternateName: "",
  gender: "",
  age: "",
  nationality: "",
  residence: "",
  occupation: "",
  role: "",
  notes: "",
};

function characterRoleText(role: string, m: Messages): string {
  if (role === "main") return m.studyCharRoleMain;
  if (role === "secondary") return m.studyCharRoleSecondary;
  if (role === "supporting") return m.studyCharRoleSupporting;
  return "";
}

function characterGenderText(gender: string, m: Messages): string {
  if (gender === "female") return m.studyCharGenderFemale;
  if (gender === "male") return m.studyCharGenderMale;
  if (gender === "other") return m.studyCharGenderOther;
  return "";
}

const NATIONALITY_OPTIONS: SearchableSelectOption[] = COUNTRIES.map((c) => ({
  value: c.code,
  label: c.labelFa,
  meta: c.labelEn,
}));

function CharacterForm({
  messages,
  draft,
  setDraft,
  busy,
  onSave,
  onCancel,
  saveLabel,
}: {
  messages: Messages;
  draft: CharacterDraft;
  setDraft: (next: CharacterDraft) => void;
  busy: boolean;
  onSave: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  const set = (patch: Partial<CharacterDraft>) => setDraft({ ...draft, ...patch });
  return (
    <div className="study-form">
      <div className="study-field">
        <Label>{messages.studyCharName}</Label>
        <Input
          value={draft.name}
          maxLength={120}
          onChange={(e) => set({ name: e.target.value })}
        />
      </div>
      <div className="study-field">
        <Label>{messages.studyCharAlternate}</Label>
        <Input
          value={draft.alternateName}
          maxLength={120}
          onChange={(e) => set({ alternateName: e.target.value })}
        />
      </div>
      <div className="study-form__row">
        <div className="study-field">
          <Label>{messages.studyCharRole}</Label>
          <select
            className="scheme-select"
            value={draft.role}
            onChange={(e) => set({ role: e.target.value })}
          >
            <option value="">{messages.studyCharNone}</option>
            <option value="main">{messages.studyCharRoleMain}</option>
            <option value="secondary">{messages.studyCharRoleSecondary}</option>
            <option value="supporting">{messages.studyCharRoleSupporting}</option>
          </select>
        </div>
        <div className="study-field">
          <Label>{messages.studyCharGender}</Label>
          <select
            className="scheme-select"
            value={draft.gender}
            onChange={(e) => set({ gender: e.target.value })}
          >
            <option value="">{messages.studyCharNone}</option>
            <option value="female">{messages.studyCharGenderFemale}</option>
            <option value="male">{messages.studyCharGenderMale}</option>
            <option value="other">{messages.studyCharGenderOther}</option>
          </select>
        </div>
      </div>
      <div className="study-form__row">
        <div className="study-field">
          <Label>{messages.studyCharAge}</Label>
          <Input
            value={draft.age}
            maxLength={40}
            onChange={(e) => set({ age: e.target.value })}
          />
        </div>
        <div className="study-field">
          <Label>{messages.studyCharNationality}</Label>
          <SearchableSelect
            value={draft.nationality}
            options={NATIONALITY_OPTIONS}
            placeholder={messages.studyCharNone}
            searchPlaceholder={messages.personNationalitySearch}
            emptyLabel={messages.personNationalityEmpty}
            onChange={(nationality) => set({ nationality })}
          />
        </div>
      </div>
      <div className="study-form__row">
        <div className="study-field">
          <Label>{messages.studyCharResidence}</Label>
          <Input
            value={draft.residence}
            maxLength={120}
            onChange={(e) => set({ residence: e.target.value })}
          />
        </div>
        <div className="study-field">
          <Label>{messages.studyCharOccupation}</Label>
          <Input
            value={draft.occupation}
            maxLength={120}
            onChange={(e) => set({ occupation: e.target.value })}
          />
        </div>
      </div>
      <div className="study-field">
        <Label>{messages.studyCharNotes}</Label>
        <textarea
          className="book-sheet__textarea"
          rows={3}
          value={draft.notes}
          maxLength={4000}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </div>
      <FormButtons
        messages={messages}
        busy={busy}
        disabled={!draft.name.trim()}
        saveLabel={saveLabel}
        onSave={onSave}
        onCancel={onCancel}
      />
    </div>
  );
}

function CharactersSection({
  messages,
  characters,
  loaded,
  failed,
  busy,
  call,
  confirmDelete,
}: {
  messages: Messages;
  characters: BookCharacterView[];
  loaded: boolean;
  failed: boolean;
  busy: boolean;
  call: (body: Record<string, unknown>) => Promise<boolean>;
  confirmDelete: () => boolean;
}) {
  const [draft, setDraft] = useState<CharacterDraft>(emptyCharacter);
  const [editID, setEditID] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<CharacterDraft>(emptyCharacter);

  async function move(index: number, dir: -1 | 1) {
    const next = [...characters];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j]!, next[index]!];
    await call({
      action: "reorder",
      kind: "characters",
      orderedIDs: next.map((c) => c.BookCharacterID),
    });
  }

  return (
    <StudySection title={messages.studyCharacters} count={characters.length}>
      {failed ? (
        <p className="study-empty">{messages.studyError}</p>
      ) : !loaded ? (
        <p className="study-empty">{messages.studyLoading}</p>
      ) : (
        <>
          <CharacterForm
            messages={messages}
            draft={draft}
            setDraft={setDraft}
            busy={busy}
            saveLabel={messages.studyCharacterAdd}
            onSave={() =>
              void call({ action: "create", kind: "characters", item: draft }).then(
                (ok) => {
                  if (ok) setDraft(emptyCharacter);
                },
              )
            }
          />
          {characters.length === 0 ? (
            <p className="study-empty">{messages.studyCharactersEmpty}</p>
          ) : null}
          <ul className="study-list">
            {characters.map((c, index) => (
              <li key={c.BookCharacterID} className="study-item">
                {editID === c.BookCharacterID ? (
                  <CharacterForm
                    messages={messages}
                    draft={editDraft}
                    setDraft={setEditDraft}
                    busy={busy}
                    onCancel={() => setEditID(null)}
                    onSave={() =>
                      void call({
                        action: "update",
                        kind: "characters",
                        itemID: c.BookCharacterID,
                        item: editDraft,
                      }).then((ok) => {
                        if (ok) setEditID(null);
                      })
                    }
                  />
                ) : (
                  <>
                    <div className="study-item__head">
                      <div className="study-item__main">
                        <strong className="study-item__name">{c.Name}</strong>
                        {c.AlternateName ? (
                          <span className="study-item__text">{c.AlternateName}</span>
                        ) : null}
                      </div>
                      <RowActions
                        messages={messages}
                        busy={busy}
                        onUp={index > 0 ? () => void move(index, -1) : undefined}
                        onDown={
                          index < characters.length - 1
                            ? () => void move(index, 1)
                            : undefined
                        }
                        onEdit={() => {
                          setEditID(c.BookCharacterID);
                          setEditDraft({
                            name: c.Name,
                            alternateName: c.AlternateName,
                            gender: c.Gender,
                            age: c.Age,
                            nationality: c.Nationality,
                            residence: c.Residence,
                            occupation: c.Occupation,
                            role: c.Role,
                            notes: c.Notes,
                          });
                        }}
                        onDelete={() => {
                          if (!confirmDelete()) return;
                          void call({
                            action: "delete",
                            kind: "characters",
                            itemID: c.BookCharacterID,
                          });
                        }}
                      />
                    </div>
                    <div className="study-item__chips">
                      {[
                        characterRoleText(c.Role, messages),
                        characterGenderText(c.Gender, messages),
                        c.Age,
                        c.Nationality ? countryLabel(c.Nationality) : "",
                        c.Residence,
                        c.Occupation,
                      ]
                        .filter(Boolean)
                        .map((text, i) => (
                          <span key={i} className="study-chip">
                            {text}
                          </span>
                        ))}
                    </div>
                    {c.Notes ? <p className="study-item__text">{c.Notes}</p> : null}
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </StudySection>
  );
}

export function BookStudyPanel({
  book,
  messages,
  onBookChanged,
}: {
  book: StudyBook;
  messages: Messages;
  onBookChanged: (book: unknown) => void;
}) {
  const bookID = book.BookID;
  const [study, setStudy] = useState<BookStudyView | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [status, setStatus] = useState<UiStatus>(deriveStatus(book));
  const [startedAt, setStartedAt] = useState(book.ReadingStartedAt ?? "");
  const [finishedAt, setFinishedAt] = useState(book.ReadingFinishedAt ?? "");
  const [progress, setProgress] = useState(book.ReadingProgressPercent ?? 0);
  const [readingMsg, setReadingMsg] = useState<string | null>(null);

  const [plotSummary, setPlotSummary] = useState(book.PlotSummary);
  const [takeaways, setTakeaways] = useState(book.ReaderTakeaways);
  const [lasting, setLasting] = useState(book.LastingImpression ?? "");
  const [evaluation, setEvaluation] = useState(book.PersonalEvaluation ?? "");
  const [rating, setRating] = useState<number | null>(book.UserRating);

  const [entryDraft, setEntryDraft] = useState<EntryDraft>(emptyEntry);
  const [entryAdding, setEntryAdding] = useState(false);
  const [entryEditID, setEntryEditID] = useState<string | null>(null);
  const [entryEditDraft, setEntryEditDraft] = useState<EntryDraft>(emptyEntry);
  const [openEntries, setOpenEntries] = useState<Record<string, boolean>>({});

  const [noteDraft, setNoteDraft] = useState<NoteDraft>(emptyNote);
  const [noteEditID, setNoteEditID] = useState<string | null>(null);
  const [noteEditDraft, setNoteEditDraft] = useState<NoteDraft>(emptyNote);

  const [quoteDraft, setQuoteDraft] = useState<QuoteDraft>(emptyQuote);
  const [quoteEditID, setQuoteEditID] = useState<string | null>(null);
  const [quoteEditDraft, setQuoteEditDraft] = useState<QuoteDraft>(emptyQuote);

  useEffect(() => {
    setStatus(deriveStatus(book));
    setStartedAt(book.ReadingStartedAt ?? "");
    setFinishedAt(book.ReadingFinishedAt ?? "");
    setProgress(book.ReadingProgressPercent ?? 0);
  }, [
    book.ReadingStatus,
    book.QueuePriority,
    book.ReadingStartedAt,
    book.ReadingFinishedAt,
    book.ReadingProgressPercent,
  ]);
  useEffect(() => setPlotSummary(book.PlotSummary), [book.PlotSummary]);
  useEffect(() => setTakeaways(book.ReaderTakeaways), [book.ReaderTakeaways]);
  useEffect(() => setLasting(book.LastingImpression ?? ""), [book.LastingImpression]);
  useEffect(
    () => setEvaluation(book.PersonalEvaluation ?? ""),
    [book.PersonalEvaluation],
  );
  useEffect(() => setRating(book.UserRating), [book.UserRating]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/books/${encodeURIComponent(bookID)}/study`);
        const data = (await res.json()) as Partial<BookStudyView>;
        if (cancelled) return;
        if (!res.ok || !data.entries || !data.notes || !data.quotes || !data.characters) {
          setLoadFailed(true);
          return;
        }
        setStudy({
          entries: data.entries,
          notes: data.notes,
          quotes: data.quotes,
          characters: data.characters,
        });
      } catch {
        if (!cancelled) setLoadFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bookID]);

  const patchBook = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await fetch(`/api/books/${encodeURIComponent(bookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { book?: unknown; error?: string };
      if (!res.ok || !data.book) throw new Error(data.error ?? "failed");
      onBookChanged(data.book);
    },
    [bookID, onBookChanged],
  );

  async function runBook(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(
        err instanceof Error && err.message === "invalid_reading_dates"
          ? messages.bookDatesInvalid
          : messages.studyError,
      );
    } finally {
      setBusy(false);
    }
  }

  async function studyCall(body: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(bookID)}/study`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as Partial<BookStudyView> & { error?: string };
      if (!res.ok || !data.entries || !data.notes || !data.quotes || !data.characters) {
        setError(messages.studyError);
        return false;
      }
      setStudy({
          entries: data.entries,
          notes: data.notes,
          quotes: data.quotes,
          characters: data.characters,
        });
      return true;
    } catch {
      setError(messages.studyError);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function changeStatus(next: UiStatus) {
    setStatus(next);
    setReadingMsg(null);
    if (next === "unread" || next === "queued") {
      setStartedAt("");
      setFinishedAt("");
      setProgress(0);
      return;
    }
    if (!startedAt && (next === "reading" || next === "read")) {
      setStartedAt(todayIso());
    }
    if (next === "read") {
      setProgress(100);
      if (!finishedAt) setFinishedAt(todayIso());
    } else if (next !== "abandoned") {
      setFinishedAt("");
    }
  }

  async function saveReadingInfo() {
    if (startedAt && finishedAt && compareIsoDates(finishedAt, startedAt) < 0) {
      setError(messages.bookDatesInvalid);
      return;
    }
    await runBook(async () => {
      const inQueue = book.QueuePriority !== null;
      if (status === "queued") {
        if (!inQueue) await patchBook({ queue: "add" });
        await patchBook({
          readingStatus: "unread",
          readingStartedAt: "",
          readingFinishedAt: "",
          readingProgressPercent: 0,
        });
      } else if (status === "unread") {
        if (inQueue) await patchBook({ queue: "remove" });
        await patchBook({
          readingStatus: "unread",
          readingStartedAt: "",
          readingFinishedAt: "",
          readingProgressPercent: 0,
        });
      } else {
        await patchBook({
          readingStatus: status,
          readingStartedAt: startedAt,
          readingFinishedAt:
            status === "read" || status === "abandoned" ? finishedAt : "",
          readingProgressPercent: status === "read" ? 100 : progress,
        });
      }
      setReadingMsg(messages.studyReadingSaved);
    });
  }

  async function saveFinalSummary() {
    await runBook(async () => {
      await patchBook({ plotSummary });
      setReadingMsg(null);
    });
  }

  async function saveWrapUp() {
    await runBook(async () => {
      await patchBook({
        readerTakeaways: takeaways,
        lastingImpression: lasting,
        personalEvaluation: evaluation,
        userRating: normalizeRating(rating),
      });
    });
  }

  const entries = study?.entries ?? [];
  const notes = useMemo(
    () =>
      [...(study?.notes ?? [])].sort((a, b) =>
        b.CreatedDateTime.localeCompare(a.CreatedDateTime),
      ),
    [study?.notes],
  );
  const quotes = study?.quotes ?? [];
  const entryTitleByID = useMemo(
    () => new Map(entries.map((e) => [e.BookContentEntryID, e.Title])),
    [entries],
  );

  function confirmDelete(): boolean {
    return window.confirm(messages.studyDeleteConfirm);
  }

  async function moveEntry(index: number, dir: -1 | 1) {
    const next = [...entries];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j]!, next[index]!];
    await studyCall({
      action: "reorder",
      kind: "entries",
      orderedIDs: next.map((e) => e.BookContentEntryID),
    });
  }

  const showFinish = status === "read" || status === "abandoned";
  const showProgress = status === "reading" || status === "paused" || status === "abandoned";
  const showStart = status !== "unread" && status !== "queued";

  return (
    <div className="study">
      <h3 className="study__heading">{messages.studyTitle}</h3>
      {error ? <p className="book-sheet__inline-error">{error}</p> : null}

      <StudySection title={messages.studyReadingInfo} defaultOpen>
        <div className="study-form">
          <div className="study-status" role="radiogroup" aria-label={messages.bookReadingStatus}>
            {STATUS_ORDER.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={status === s}
                className={cn("study-status__chip", status === s && "is-active")}
                onClick={() => changeStatus(s)}
              >
                {statusText(s, messages)}
              </button>
            ))}
          </div>
          {showStart || showFinish ? (
            <div className="study-form__row study-form__row--dates">
              {showStart ? (
                <div className="study-field">
                  <Label>{messages.bookReadingStartedAt}</Label>
                  <JalaliDatePicker
                    value={startedAt}
                    onChange={setStartedAt}
                    placeholder={messages.bookDatePlaceholder}
                    clearLabel={messages.bookDateClear}
                  />
                </div>
              ) : null}
              {showFinish ? (
                <div className="study-field">
                  <Label>{messages.bookReadingFinishedAt}</Label>
                  <JalaliDatePicker
                    value={finishedAt}
                    onChange={setFinishedAt}
                    placeholder={messages.bookDatePlaceholder}
                    clearLabel={messages.bookDateClear}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          {showProgress ? (
            <div className="study-field">
              <Label>
                {messages.studyProgress}
                <span className="study-field__value">
                  {progress.toLocaleString("fa-IR")}٪
                </span>
              </Label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                className="study-range"
                onChange={(e) => setProgress(Number(e.target.value))}
              />
            </div>
          ) : null}
          <FormButtons
            messages={messages}
            busy={busy}
            onSave={() => void saveReadingInfo()}
          />
          {readingMsg ? <p className="study-saved">{readingMsg}</p> : null}
        </div>
      </StudySection>

      <StudySection title={messages.studyContentMap} count={entries.length}>
        {loadFailed ? (
          <p className="study-empty">{messages.studyError}</p>
        ) : !study ? (
          <p className="study-empty">{messages.studyLoading}</p>
        ) : (
          <>
            {entries.length === 0 && !entryAdding ? (
              <p className="study-empty">{messages.studyEntriesEmpty}</p>
            ) : null}
            <ol className="study-list">
              {entries.map((entry, index) => (
                <li key={entry.BookContentEntryID} className="study-item">
                  {entryEditID === entry.BookContentEntryID ? (
                    <EntryForm
                      messages={messages}
                      draft={entryEditDraft}
                      setDraft={setEntryEditDraft}
                      busy={busy}
                      onCancel={() => setEntryEditID(null)}
                      onSave={() =>
                        void studyCall({
                          action: "update",
                          kind: "entries",
                          itemID: entry.BookContentEntryID,
                          item: entryEditDraft,
                        }).then((ok) => {
                          if (ok) setEntryEditID(null);
                        })
                      }
                    />
                  ) : (
                    <>
                      <div className="study-item__head">
                        <button
                          type="button"
                          className="study-item__title"
                          aria-expanded={!!openEntries[entry.BookContentEntryID]}
                          onClick={() =>
                            setOpenEntries((o) => ({
                              ...o,
                              [entry.BookContentEntryID]: !o[entry.BookContentEntryID],
                            }))
                          }
                        >
                          <span>{entry.Title}</span>
                          {entry.EntryType ? (
                            <span className="study-chip">
                              {entryTypeText(entry.EntryType, messages)}
                            </span>
                          ) : null}
                        </button>
                        <RowActions
                          messages={messages}
                          busy={busy}
                          onUp={index > 0 ? () => void moveEntry(index, -1) : undefined}
                          onDown={
                            index < entries.length - 1
                              ? () => void moveEntry(index, 1)
                              : undefined
                          }
                          onEdit={() => {
                            setEntryEditID(entry.BookContentEntryID);
                            setEntryEditDraft({
                              title: entry.Title,
                              entryType: entry.EntryType,
                              summary: entry.Summary,
                              notes: entry.Notes,
                            });
                          }}
                          onDelete={() => {
                            if (!confirmDelete()) return;
                            void studyCall({
                              action: "delete",
                              kind: "entries",
                              itemID: entry.BookContentEntryID,
                            });
                          }}
                        />
                      </div>
                      {openEntries[entry.BookContentEntryID] ? (
                        <div className="study-item__body">
                          {entry.Summary ? (
                            <p>
                              <strong>{messages.studyEntrySummary}: </strong>
                              {entry.Summary}
                            </p>
                          ) : null}
                          {entry.Notes ? (
                            <p>
                              <strong>{messages.studyEntryNotes}: </strong>
                              {entry.Notes}
                            </p>
                          ) : null}
                          {!entry.Summary && !entry.Notes ? (
                            <p className="study-empty">—</p>
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  )}
                </li>
              ))}
            </ol>
            {entryAdding ? (
              <EntryForm
                messages={messages}
                draft={entryDraft}
                setDraft={setEntryDraft}
                busy={busy}
                saveLabel={messages.studyAdd}
                onCancel={() => {
                  setEntryAdding(false);
                  setEntryDraft(emptyEntry);
                }}
                onSave={() =>
                  void studyCall({ action: "create", kind: "entries", item: entryDraft }).then(
                    (ok) => {
                      if (ok) setEntryDraft(emptyEntry);
                    },
                  )
                }
              />
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="study-add"
                onClick={() => setEntryAdding(true)}
              >
                <Plus size={14} /> {messages.studyEntryAdd}
              </Button>
            )}
          </>
        )}
      </StudySection>

      <StudySection title={messages.studyNotes} count={notes.length}>
        {loadFailed ? (
          <p className="study-empty">{messages.studyError}</p>
        ) : !study ? (
          <p className="study-empty">{messages.studyLoading}</p>
        ) : (
          <>
            <NoteForm
              messages={messages}
              draft={noteDraft}
              setDraft={setNoteDraft}
              entries={entries}
              busy={busy}
              saveLabel={messages.studyNoteAdd}
              onSave={() =>
                void studyCall({
                  action: "create",
                  kind: "notes",
                  item: {
                    title: noteDraft.title,
                    body: noteDraft.body,
                    noteType: noteDraft.noteType,
                    entryID: noteDraft.entryID || null,
                  },
                }).then((ok) => {
                  if (ok) setNoteDraft(emptyNote);
                })
              }
            />
            {notes.length === 0 ? (
              <p className="study-empty">{messages.studyNotesEmpty}</p>
            ) : null}
            <ul className="study-list">
              {notes.map((note: BookNoteView) => (
                <li key={note.BookNoteID} className="study-item">
                  {noteEditID === note.BookNoteID ? (
                    <NoteForm
                      messages={messages}
                      draft={noteEditDraft}
                      setDraft={setNoteEditDraft}
                      entries={entries}
                      busy={busy}
                      onCancel={() => setNoteEditID(null)}
                      onSave={() =>
                        void studyCall({
                          action: "update",
                          kind: "notes",
                          itemID: note.BookNoteID,
                          item: {
                            title: noteEditDraft.title,
                            body: noteEditDraft.body,
                            noteType: noteEditDraft.noteType,
                            entryID: noteEditDraft.entryID || null,
                          },
                        }).then((ok) => {
                          if (ok) setNoteEditID(null);
                        })
                      }
                    />
                  ) : (
                    <>
                      <div className="study-item__head">
                        <div className="study-item__main">
                          {note.Title ? (
                            <strong className="study-item__name">{note.Title}</strong>
                          ) : null}
                          <div className="study-item__chips">
                            {note.NoteType ? (
                              <span className="study-chip">
                                {noteTypeText(note.NoteType, messages)}
                              </span>
                            ) : null}
                            {note.BookContentEntryID &&
                            entryTitleByID.get(note.BookContentEntryID) ? (
                              <span className="study-chip study-chip--link">
                                {entryTitleByID.get(note.BookContentEntryID)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <RowActions
                          messages={messages}
                          busy={busy}
                          onEdit={() => {
                            setNoteEditID(note.BookNoteID);
                            setNoteEditDraft({
                              title: note.Title,
                              body: note.Body,
                              noteType: note.NoteType,
                              entryID: note.BookContentEntryID ?? "",
                            });
                          }}
                          onDelete={() => {
                            if (!confirmDelete()) return;
                            void studyCall({
                              action: "delete",
                              kind: "notes",
                              itemID: note.BookNoteID,
                            });
                          }}
                        />
                      </div>
                      {note.Body ? <p className="study-item__text">{note.Body}</p> : null}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </StudySection>

      <CharactersSection
        messages={messages}
        characters={study?.characters ?? []}
        loaded={!!study}
        failed={loadFailed}
        busy={busy}
        call={studyCall}
        confirmDelete={confirmDelete}
      />

      <StudySection title={messages.studyQuotes} count={quotes.length}>
        {loadFailed ? (
          <p className="study-empty">{messages.studyError}</p>
        ) : !study ? (
          <p className="study-empty">{messages.studyLoading}</p>
        ) : (
          <>
            <QuoteForm
              messages={messages}
              draft={quoteDraft}
              setDraft={setQuoteDraft}
              busy={busy}
              saveLabel={messages.studyQuoteAdd}
              onSave={() =>
                void studyCall({ action: "create", kind: "quotes", item: quoteDraft }).then(
                  (ok) => {
                    if (ok) setQuoteDraft(emptyQuote);
                  },
                )
              }
            />
            {quotes.length === 0 ? (
              <p className="study-empty">{messages.studyQuotesEmpty}</p>
            ) : null}
            <ul className="study-list">
              {quotes.map((q: BookQuoteView) => (
                <li key={q.BookQuoteID} className="study-item">
                  {quoteEditID === q.BookQuoteID ? (
                    <QuoteForm
                      messages={messages}
                      draft={quoteEditDraft}
                      setDraft={setQuoteEditDraft}
                      busy={busy}
                      onCancel={() => setQuoteEditID(null)}
                      onSave={() =>
                        void studyCall({
                          action: "update",
                          kind: "quotes",
                          itemID: q.BookQuoteID,
                          item: quoteEditDraft,
                        }).then((ok) => {
                          if (ok) setQuoteEditID(null);
                        })
                      }
                    />
                  ) : (
                    <>
                      <div className="study-item__head">
                        <blockquote className="study-quote">{q.Text}</blockquote>
                        <RowActions
                          messages={messages}
                          busy={busy}
                          onEdit={() => {
                            setQuoteEditID(q.BookQuoteID);
                            setQuoteEditDraft({
                              text: q.Text,
                              pageNumber: q.PageNumber,
                              personalNote: q.PersonalNote,
                            });
                          }}
                          onDelete={() => {
                            if (!confirmDelete()) return;
                            void studyCall({
                              action: "delete",
                              kind: "quotes",
                              itemID: q.BookQuoteID,
                            });
                          }}
                        />
                      </div>
                      {q.PageNumber ? (
                        <span className="study-chip">
                          {messages.studyQuotePage} {q.PageNumber}
                        </span>
                      ) : null}
                      {q.PersonalNote ? (
                        <p className="study-item__text">{q.PersonalNote}</p>
                      ) : null}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </StudySection>

      <StudySection title={messages.studyFinalSummary}>
        <div className="study-form">
          <textarea
            className="book-sheet__textarea"
            rows={5}
            placeholder={messages.studyFinalSummaryHint}
            aria-label={messages.studyFinalSummary}
            value={plotSummary}
            maxLength={8000}
            onChange={(e) => setPlotSummary(e.target.value)}
          />
          <FormButtons
            messages={messages}
            busy={busy}
            disabled={plotSummary.trim() === book.PlotSummary.trim()}
            onSave={() => void saveFinalSummary()}
          />
        </div>
      </StudySection>

      <StudySection title={messages.studyWrapUp}>
        <div className="study-form">
          <div className="study-field">
            <Label>{messages.studyTakeaway}</Label>
            <textarea
              className="book-sheet__textarea"
              rows={3}
              value={takeaways}
              maxLength={8000}
              onChange={(e) => setTakeaways(e.target.value)}
            />
          </div>
          <div className="study-field">
            <Label>{messages.studyLasting}</Label>
            <textarea
              className="book-sheet__textarea"
              rows={3}
              value={lasting}
              maxLength={8000}
              onChange={(e) => setLasting(e.target.value)}
            />
          </div>
          <div className="study-field">
            <Label>{messages.studyEvaluation}</Label>
            <textarea
              className="book-sheet__textarea"
              rows={3}
              value={evaluation}
              maxLength={8000}
              onChange={(e) => setEvaluation(e.target.value)}
            />
          </div>
          <div className="study-field">
            <Label>{messages.studyRating}</Label>
            <BookRating
              value={rating}
              clearLabel={messages.bookUserRatingClear}
              onChange={setRating}
            />
          </div>
          <FormButtons
            messages={messages}
            busy={busy}
            onSave={() => void saveWrapUp()}
          />
        </div>
      </StudySection>
    </div>
  );
}
