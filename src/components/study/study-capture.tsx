"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { BookStudyView } from "@/lib/book-study";
import type { Messages } from "@/lib/i18n";
import { pointFamily } from "@/lib/catalogs/study-catalogs";
import {
  FormButtons,
  LinkPicker,
  PageRangeFields,
  buildStudyTree,
  nodeOptions,
} from "@/components/study/study-shared";
import { PointTypeChips } from "@/components/study/study-points";
import { cn } from "@/lib/utils";

type Scope = "book" | "node" | "new";

export type CaptureResult = { entryIDs: string[] } | null;

/** Short form for logging while reading: scope → about → note → elements. */
export function QuickCapture({
  messages,
  study,
  busy,
  capture,
}: {
  messages: Messages;
  study: BookStudyView;
  busy: boolean;
  capture: (body: Record<string, unknown>) => Promise<CaptureResult>;
}) {
  const tree = useMemo(() => buildStudyTree(study.entries), [study.entries]);
  const nodeOpts = useMemo(() => nodeOptions(tree), [tree]);
  const elementOpts = useMemo(
    () => study.characters.map((c) => ({ value: c.BookCharacterID, label: c.Name })),
    [study.characters],
  );

  const [scope, setScope] = useState<Scope>(study.entries.length ? "node" : "book");
  const [entryID, setEntryID] = useState("");
  const [newKind, setNewKind] = useState<"chapter" | "part">("chapter");
  const [newTitle, setNewTitle] = useState("");
  const [newNumber, setNewNumber] = useState("");
  const [pageFrom, setPageFrom] = useState("");
  const [pageTo, setPageTo] = useState("");
  const [aboutTitle, setAboutTitle] = useState("");
  const [aboutKind, setAboutKind] = useState<"topic" | "idea">("topic");
  const [aboutSummary, setAboutSummary] = useState("");
  const [pointType, setPointType] = useState("idea");
  const [pointText, setPointText] = useState("");
  const [elements, setElements] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const scopeReady =
    scope === "book" || (scope === "node" ? !!entryID : !!newTitle.trim());
  const hasContent =
    !!aboutTitle.trim() ||
    !!pointText.trim() ||
    scope === "new" ||
    (scope === "node" && elements.length > 0);

  async function save() {
    setSaved(false);
    const result = await capture({
      action: "capture",
      capture: {
        scope,
        entryID: scope === "node" ? entryID : scope === "new" && entryID ? entryID : null,
        newNode:
          scope === "new"
            ? {
                title: newTitle,
                entryType: newKind,
                chapterNumber: newKind === "chapter" ? newNumber : "",
                pageFrom,
                pageTo,
              }
            : undefined,
        pageFrom,
        pageTo,
        about: aboutTitle.trim()
          ? { title: aboutTitle, entryType: aboutKind, summary: aboutSummary }
          : undefined,
        note: pointText.trim()
          ? { family: pointFamily(pointType), type: pointType, text: pointText }
          : undefined,
        elementIDs: elements,
      },
    });
    if (!result) return;
    if (scope === "new" && result.entryIDs[0]) {
      setScope("node");
      setEntryID(result.entryIDs[0]);
      setNewTitle("");
      setNewNumber("");
    }
    setAboutTitle("");
    setAboutSummary("");
    setPointText("");
    setElements([]);
    setSaved(true);
  }

  const scopes: Array<[Scope, string]> = [
    ["book", messages.studyScopeBook],
    ["node", messages.studyScopeNode],
    ["new", messages.studyScopeNew],
  ];

  return (
    <fieldset className="save-lock study-form study-capture" disabled={busy}>
      <div className="study-field">
        <Label>{messages.studyCaptureScope}</Label>
        <div className="scheme-segment" role="radiogroup">
          {scopes
            .filter(([s]) => s !== "node" || nodeOpts.length > 0)
            .map(([s, label]) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={scope === s}
                className={cn("scheme-segment__item", scope === s && "is-active")}
                disabled={busy}
                onClick={() => {
                  setScope(s);
                  setSaved(false);
                }}
              >
                {label}
              </button>
            ))}
        </div>
      </div>
      {scope === "node" ? (
        <SearchableSelect
          value={entryID}
          options={nodeOpts}
          placeholder={messages.studyPickPlaceholder}
          searchPlaceholder={messages.studyPickSearch}
          emptyLabel={messages.studyPickEmpty}
          onChange={setEntryID}
        />
      ) : null}
      {scope === "new" ? (
        <div className="study-form__row">
          <select
            className="scheme-select study-form__select"
            aria-label={messages.studyNodeKind}
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as "chapter" | "part")}
          >
            <option value="chapter">فصل</option>
            <option value="part">بخش</option>
          </select>
          {newKind === "chapter" ? (
            <Input
              className="study-form__page"
              value={newNumber}
              maxLength={20}
              inputMode="numeric"
              placeholder={messages.studyNodeChapter}
              aria-label={messages.studyNodeChapter}
              onChange={(e) => setNewNumber(e.target.value)}
            />
          ) : null}
          <Input
            value={newTitle}
            maxLength={200}
            placeholder={messages.studyNodeTitle}
            aria-label={messages.studyNodeTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
        </div>
      ) : null}
      {scope !== "book" ? (
        <PageRangeFields
          from={pageFrom}
          to={pageTo}
          messages={messages}
          onChange={({ from, to }) => {
            setPageFrom(from);
            setPageTo(to);
          }}
        />
      ) : null}

      <div className="study-field">
        <Label>{messages.studyCaptureAbout}</Label>
        <div className="study-form__row">
          <Input
            value={aboutTitle}
            maxLength={200}
            placeholder={messages.studyCaptureAboutHint}
            aria-label={messages.studyCaptureAbout}
            onChange={(e) => setAboutTitle(e.target.value)}
          />
          <select
            className="scheme-select study-form__select"
            aria-label={messages.studyCaptureAboutKind}
            value={aboutKind}
            onChange={(e) => setAboutKind(e.target.value as "topic" | "idea")}
          >
            <option value="topic">موضوع</option>
            <option value="idea">ایده</option>
          </select>
        </div>
        {aboutTitle.trim() ? (
          <textarea
            className="book-sheet__textarea"
            rows={2}
            placeholder={messages.studyNodeSummary}
            aria-label={messages.studyNodeSummary}
            value={aboutSummary}
            maxLength={8000}
            onChange={(e) => setAboutSummary(e.target.value)}
          />
        ) : null}
      </div>

      <div className="study-field">
        <Label>{messages.studyCapturePoint}</Label>
        <PointTypeChips value={pointType} onChange={setPointType} />
        <textarea
          className="book-sheet__textarea"
          rows={3}
          placeholder={messages.studyPointText}
          aria-label={messages.studyPointText}
          value={pointText}
          maxLength={8000}
          onChange={(e) => setPointText(e.target.value)}
        />
      </div>

      {elementOpts.length ? (
        <div className="study-field">
          <Label>{messages.studyCaptureElements}</Label>
          <LinkPicker
            values={elements}
            options={elementOpts}
            messages={messages}
            onChange={setElements}
          />
        </div>
      ) : null}

      <FormButtons
        messages={messages}
        busy={busy}
        disabled={!scopeReady || !hasContent}
        saveLabel={messages.studyCaptureSave}
        onSave={() => void save()}
      />
      {saved ? <p className="study-saved">{messages.studyCaptureSaved}</p> : null}
    </fieldset>
  );
}
