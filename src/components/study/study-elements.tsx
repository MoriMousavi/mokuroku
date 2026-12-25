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
import type { BookCharacterView, BookStudyView } from "@/lib/book-study";
import type { Messages } from "@/lib/i18n";
import { COUNTRIES, countryLabel } from "@/lib/catalogs/countries";
import { ELEMENT_KINDS, POINT_KINDS, studyLabel } from "@/lib/catalogs/study-catalogs";
import {
  FormButtons,
  LinkPicker,
  RowActions,
  buildStudyTree,
  linkedIDs,
  nodeLabel,
  nodeOptions,
  outgoingIDs,
  type StudyCall,
} from "@/components/study/study-shared";
import { cn } from "@/lib/utils";

type ElementDraft = {
  elementType: string;
  name: string;
  alternateName: string;
  gender: string;
  age: string;
  nationality: string;
  residence: string;
  occupation: string;
  role: string;
  notes: string;
  places: string[];
};

const emptyElement = (elementType = "character"): ElementDraft => ({
  elementType,
  name: "",
  alternateName: "",
  gender: "",
  age: "",
  nationality: "",
  residence: "",
  occupation: "",
  role: "",
  notes: "",
  places: [],
});

const NATIONALITY_OPTIONS: SearchableSelectOption[] = COUNTRIES.map((c) => ({
  value: c.code,
  label: c.labelFa,
  meta: c.labelEn,
}));

const isPersonKind = (t: string) => t === "character" || t === "person";

function roleText(role: string, m: Messages): string {
  if (role === "main") return m.studyCharRoleMain;
  if (role === "secondary") return m.studyCharRoleSecondary;
  if (role === "supporting") return m.studyCharRoleSupporting;
  return "";
}

function genderText(gender: string, m: Messages): string {
  if (gender === "female") return m.studyCharGenderFemale;
  if (gender === "male") return m.studyCharGenderMale;
  if (gender === "other") return m.studyCharGenderOther;
  return "";
}

function elementPayload(d: ElementDraft) {
  const person = isPersonKind(d.elementType);
  return {
    elementType: d.elementType,
    name: d.name,
    alternateName: d.alternateName,
    gender: person ? d.gender : "",
    age: person ? d.age : "",
    nationality: person ? d.nationality : "",
    residence: person ? d.residence : "",
    occupation: person ? d.occupation : "",
    role: person ? d.role : "",
    notes: d.notes,
    links: d.places.map((id) => ({ kind: "entries", id })),
  };
}

function ElementForm({
  messages,
  draft,
  setDraft,
  placeOptions,
  busy,
  onSave,
  onCancel,
  saveLabel,
}: {
  messages: Messages;
  draft: ElementDraft;
  setDraft: (d: ElementDraft) => void;
  placeOptions: SearchableSelectOption[];
  busy: boolean;
  onSave: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  const set = (patch: Partial<ElementDraft>) => setDraft({ ...draft, ...patch });
  const [more, setMore] = useState(
    !!(draft.role || draft.gender || draft.age || draft.nationality || draft.residence || draft.occupation),
  );
  const person = isPersonKind(draft.elementType);
  return (
    <fieldset className="save-lock study-form" disabled={busy}>
      <div className="study-form__row">
        <div className="study-field">
          <Label>{messages.studyElementType}</Label>
          <select
            className="scheme-select"
            value={draft.elementType}
            onChange={(e) => set({ elementType: e.target.value })}
          >
            {ELEMENT_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.labelFa}
              </option>
            ))}
          </select>
        </div>
        <div className="study-field">
          <Label>{messages.studyElementName}</Label>
          <Input
            value={draft.name}
            maxLength={120}
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
      </div>
      <div className="study-field">
        <Label>{messages.studyNodeDescription}</Label>
        <textarea
          className="book-sheet__textarea"
          rows={2}
          value={draft.notes}
          maxLength={4000}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </div>
      {placeOptions.length ? (
        <div className="study-field">
          <Label>{messages.studyElementPlaces}</Label>
          <LinkPicker
            values={draft.places}
            options={placeOptions}
            messages={messages}
            onChange={(places) => set({ places })}
          />
        </div>
      ) : null}
      <button
        type="button"
        className="study-more-toggle"
        aria-expanded={more}
        onClick={() => setMore((v) => !v)}
      >
        {messages.studyElementMore}
      </button>
      {more ? (
        <>
          <div className="study-field">
            <Label>{messages.studyCharAlternate}</Label>
            <Input
              value={draft.alternateName}
              maxLength={120}
              onChange={(e) => set({ alternateName: e.target.value })}
            />
          </div>
          {person ? (
            <>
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
            </>
          ) : null}
        </>
      ) : null}
      <FormButtons
        messages={messages}
        busy={busy}
        disabled={!draft.name.trim()}
        saveLabel={saveLabel}
        onSave={onSave}
        onCancel={onCancel}
      />
    </fieldset>
  );
}

export function ElementsEditor({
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
  const placeOptions = useMemo(() => nodeOptions(tree), [tree]);
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<ElementDraft>(emptyElement());
  const [editID, setEditID] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ElementDraft>(emptyElement());
  const [openID, setOpenID] = useState<string | null>(null);

  const elements = study.characters;
  const presentKinds = ELEMENT_KINDS.filter((k) =>
    elements.some((e) => e.ElementType === k.value),
  );
  const shown = filter ? elements.filter((e) => e.ElementType === filter) : elements;

  async function move(list: BookCharacterView[], index: number, dir: -1 | 1) {
    const all = [...elements];
    const a = list[index];
    const b = list[index + dir];
    if (!a || !b) return;
    const ia = all.indexOf(a);
    const ib = all.indexOf(b);
    [all[ia], all[ib]] = [all[ib]!, all[ia]!];
    await call({
      action: "reorder",
      kind: "characters",
      orderedIDs: all.map((c) => c.BookCharacterID),
    });
  }

  return (
    <>
      {presentKinds.length > 1 ? (
        <div className="study-filter" role="tablist">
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
      {elements.length === 0 && !adding ? (
        <p className="study-empty">{messages.studyElementsEmpty}</p>
      ) : null}
      <ul className="study-list">
        {shown.map((c, index) => {
          const id = c.BookCharacterID;
          const places = linkedIDs(study.links, "characters", id, "entries")
            .map((nid) => tree.byID.get(nid))
            .filter(Boolean);
          const notes = study.notes.filter((n) =>
            linkedIDs(study.links, "notes", n.BookNoteID, "characters").includes(id),
          );
          const quotes = study.quotes.filter((q) =>
            linkedIDs(study.links, "quotes", q.BookQuoteID, "characters").includes(id),
          );
          return (
            <li key={id} className="study-item">
              {editID === id ? (
                <ElementForm
                  messages={messages}
                  draft={editDraft}
                  setDraft={setEditDraft}
                  placeOptions={placeOptions}
                  busy={busy}
                  onCancel={() => setEditID(null)}
                  onSave={() =>
                    void call({
                      action: "update",
                      kind: "characters",
                      itemID: id,
                      item: elementPayload(editDraft),
                    }).then((ok) => {
                      if (ok) setEditID(null);
                    })
                  }
                />
              ) : (
                <>
                  <div className="study-item__head">
                    <button
                      type="button"
                      className="study-item__title"
                      aria-expanded={openID === id}
                      onClick={() => setOpenID((v) => (v === id ? null : id))}
                    >
                      <span>{c.Name}</span>
                      <span className="study-chip">{studyLabel(ELEMENT_KINDS, c.ElementType)}</span>
                    </button>
                    <RowActions
                      messages={messages}
                      busy={busy}
                      onUp={index > 0 ? () => void move(shown, index, -1) : undefined}
                      onDown={
                        index < shown.length - 1 ? () => void move(shown, index, 1) : undefined
                      }
                      onEdit={() => {
                        setEditID(id);
                        setEditDraft({
                          elementType: c.ElementType || "character",
                          name: c.Name,
                          alternateName: c.AlternateName,
                          gender: c.Gender,
                          age: c.Age,
                          nationality: c.Nationality,
                          residence: c.Residence,
                          occupation: c.Occupation,
                          role: c.Role,
                          notes: c.Notes,
                          places: outgoingIDs(study.links, "characters", id, "entries"),
                        });
                      }}
                      onDelete={() => {
                        if (!confirmDelete()) return;
                        void call({ action: "delete", kind: "characters", itemID: id });
                      }}
                    />
                  </div>
                  <div className="study-item__chips">
                    {[
                      c.AlternateName,
                      roleText(c.Role, messages),
                      genderText(c.Gender, messages),
                      c.Age,
                      c.Nationality ? countryLabel(c.Nationality) : "",
                      c.Residence,
                      c.Occupation,
                    ]
                      .filter(Boolean)
                      .map((text, i) => (
                        <span key={i} className="study-chip study-chip--muted">
                          {text}
                        </span>
                      ))}
                  </div>
                  {openID === id ? (
                    <div className="study-item__body">
                      {c.Notes ? <p className="study-item__text">{c.Notes}</p> : null}
                      {places.length ? (
                        <div className="study-item__chips">
                          {places.map((p) => (
                            <span key={p!.BookContentEntryID} className="study-chip study-chip--link">
                              {nodeLabel(p!)}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      {notes.length || quotes.length ? (
                        <ul className="study-node__points">
                          {quotes.map((q) => (
                            <li key={q.BookQuoteID}>
                              <span className="study-chip">
                                {studyLabel(POINT_KINDS, q.QuoteType)}
                              </span>
                              <span className="study-node__point-text">{q.Title || q.Text}</span>
                            </li>
                          ))}
                          {notes.map((n) => (
                            <li key={n.BookNoteID}>
                              {n.NoteType ? (
                                <span className="study-chip">
                                  {studyLabel(POINT_KINDS, n.NoteType)}
                                </span>
                              ) : null}
                              <span className="study-node__point-text">{n.Title || n.Body}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {!c.Notes && !places.length && !notes.length && !quotes.length ? (
                        <p className="study-empty">—</p>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {adding ? (
        <ElementForm
          messages={messages}
          draft={draft}
          setDraft={setDraft}
          placeOptions={placeOptions}
          busy={busy}
          saveLabel={messages.studyElementAdd}
          onCancel={() => setAdding(false)}
          onSave={() =>
            void call({ action: "create", kind: "characters", item: elementPayload(draft) }).then(
              (ok) => {
                if (ok) setDraft(emptyElement(draft.elementType));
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
          disabled={busy}
          onClick={() => setAdding(true)}
        >
          <Plus size={14} /> {messages.studyElementAdd}
        </Button>
      )}
    </>
  );
}
