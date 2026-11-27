"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ChevronLeft, Pencil } from "lucide-react";
import type { BookStudyView, ContentEntryView } from "@/lib/book-study";
import type { Messages } from "@/lib/i18n";
import {
  ELEMENT_KINDS,
  POINT_KINDS,
  STRUCTURE_KINDS,
  pageRangeText,
  studyLabel,
} from "@/lib/catalogs/study-catalogs";
import { countryLabel } from "@/lib/catalogs/countries";
import { buildStudyTree, linkedIDs, nodeLabel } from "@/components/study/study-shared";
import { pointRows, type PointRow } from "@/components/study/study-points";
import { analysisFields, type AnalysisBook } from "@/components/study/study-analysis";
import { AuthorLinks, openBook } from "@/components/library/book-links";

export type DossierBook = AnalysisBook & {
  BookID: string;
  Title: string;
  Author: string;
  Translator?: string;
  PageCount?: number | null;
  ChapterCount?: number | null;
  ReadingStatus: string;
};

type Focus = { kind: "node"; id: string } | { kind: "element"; id: string } | null;

const fa = (n: number) => n.toLocaleString("fa-IR");

function statusLabel(status: string, m: Messages): string {
  switch (status) {
    case "reading":
      return m.readingStatusReading;
    case "read":
      return m.readingStatusRead;
    case "abandoned":
      return m.readingStatusAbandoned;
    case "paused":
      return m.readingStatusPaused;
    default:
      return m.studyStatusUnread;
  }
}

export function StudyDossier({
  book,
  study,
  messages,
}: {
  book: DossierBook;
  study: BookStudyView;
  messages: Messages;
}) {
  const tree = useMemo(() => buildStudyTree(study.entries), [study.entries]);
  const points = useMemo(() => pointRows(study), [study]);
  const elementByID = useMemo(
    () => new Map(study.characters.map((c) => [c.BookCharacterID, c])),
    [study.characters],
  );
  const [focus, setFocus] = useState<Focus>(null);
  const [history, setHistory] = useState<Focus[]>([]);

  function go(next: Focus) {
    setHistory((h) => [...h, focus]);
    setFocus(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function back() {
    setHistory((h) => {
      const copy = [...h];
      setFocus(copy.pop() ?? null);
      return copy;
    });
  }

  const pointElements = (p: PointRow) =>
    linkedIDs(study.links, p.family, p.id, "characters")
      .map((id) => elementByID.get(id))
      .filter(Boolean);

  function PointItem({ p, showNode = true }: { p: PointRow; showNode?: boolean }) {
    const node = p.entryID ? tree.byID.get(p.entryID) : undefined;
    const pages = pageRangeText(p.pageFrom, p.pageTo);
    return (
      <li className="dossier-point">
        <div className="dossier-point__meta">
          <span className="study-chip">{studyLabel(POINT_KINDS, p.type) || messages.studyCapturePoint}</span>
          {pages ? <span className="study-chip study-chip--muted">{pages}</span> : null}
          {showNode && node ? (
            <button
              type="button"
              className="study-chip study-chip--link"
              onClick={() => go({ kind: "node", id: node.BookContentEntryID })}
            >
              {nodeLabel(node)}
            </button>
          ) : null}
          {pointElements(p).map((el) => (
            <button
              key={el!.BookCharacterID}
              type="button"
              className="study-chip study-chip--element"
              onClick={() => go({ kind: "element", id: el!.BookCharacterID })}
            >
              {el!.Name}
            </button>
          ))}
        </div>
        {p.title ? <strong className="dossier-point__title">{p.title}</strong> : null}
        {p.text ? (
          p.family === "quotes" ? (
            <blockquote className="study-quote">{p.text}</blockquote>
          ) : (
            <p className="dossier-text">{p.text}</p>
          )
        ) : null}
        {p.description ? <p className="dossier-text dossier-text--muted">{p.description}</p> : null}
      </li>
    );
  }

  function Outline({ parent, depth }: { parent: string | null; depth: number }) {
    const kids = tree.childrenOf(parent);
    if (!kids.length) return null;
    return (
      <ol className={depth ? "dossier-outline dossier-outline--nested" : "dossier-outline"}>
        {kids.map((n) => {
          const pages = pageRangeText(n.PageFrom, n.PageTo);
          const count =
            points.filter((p) => p.entryID === n.BookContentEntryID).length;
          return (
            <li key={n.BookContentEntryID}>
              <button
                type="button"
                className="dossier-outline__node"
                onClick={() => go({ kind: "node", id: n.BookContentEntryID })}
              >
                <span className="dossier-outline__title">{nodeLabel(n)}</span>
                <span className="dossier-outline__meta">
                  {n.EntryType && n.EntryType !== "chapter" ? (
                    <span className="study-chip">{studyLabel(STRUCTURE_KINDS, n.EntryType)}</span>
                  ) : null}
                  {pages ? <span className="study-chip study-chip--muted">{pages}</span> : null}
                  {count ? (
                    <span className="study-chip study-chip--muted">
                      {fa(count)} {messages.studyCapturePoint}
                    </span>
                  ) : null}
                  <ChevronLeft size={15} aria-hidden />
                </span>
              </button>
              {n.Summary ? <p className="dossier-outline__summary">{n.Summary}</p> : null}
              <Outline parent={n.BookContentEntryID} depth={depth + 1} />
            </li>
          );
        })}
      </ol>
    );
  }

  function NodeView({ node }: { node: ContentEntryView }) {
    const id = node.BookContentEntryID;
    const path = tree.path(id);
    const children = tree.childrenOf(id);
    const inside = tree.descendants(id);
    const own = points.filter((p) => p.entryID === id);
    const nested = points.filter((p) => p.entryID && inside.has(p.entryID));
    const elementIDs = new Set([
      ...linkedIDs(study.links, "entries", id, "characters"),
      ...own.flatMap((p) => linkedIDs(study.links, p.family, p.id, "characters")),
    ]);
    const related = linkedIDs(study.links, "entries", id, "entries")
      .map((nid) => tree.byID.get(nid))
      .filter(Boolean) as ContentEntryView[];
    const pages = pageRangeText(node.PageFrom, node.PageTo);
    return (
      <article className="dossier-focus">
        <nav className="dossier-crumbs" aria-label={messages.studyStructure}>
          <button type="button" onClick={() => go(null)}>
            {book.Title}
          </button>
          {path.slice(0, -1).map((p) => (
            <button
              key={p.BookContentEntryID}
              type="button"
              onClick={() => go({ kind: "node", id: p.BookContentEntryID })}
            >
              {p.Title}
            </button>
          ))}
        </nav>
        <header className="dossier-focus__head">
          <h2>{nodeLabel(node)}</h2>
          <div className="study-item__chips">
            {node.EntryType ? (
              <span className="study-chip">{studyLabel(STRUCTURE_KINDS, node.EntryType)}</span>
            ) : null}
            {pages ? <span className="study-chip study-chip--muted">{pages}</span> : null}
          </div>
        </header>
        {node.Summary ? (
          <section className="dossier-block">
            <h3>{messages.studyNodeSummary}</h3>
            <p className="dossier-text">{node.Summary}</p>
          </section>
        ) : null}
        {node.Notes ? (
          <section className="dossier-block">
            <h3>{messages.studyNodeDescription}</h3>
            <p className="dossier-text">{node.Notes}</p>
          </section>
        ) : null}
        {children.length ? (
          <section className="dossier-block">
            <h3>{messages.studyChildren}</h3>
            <Outline parent={id} depth={0} />
          </section>
        ) : null}
        {elementIDs.size || related.length ? (
          <section className="dossier-block">
            <h3>{messages.studyRelated}</h3>
            <div className="study-item__chips">
              {[...elementIDs].map((eid) => {
                const el = elementByID.get(eid);
                if (!el) return null;
                return (
                  <button
                    key={eid}
                    type="button"
                    className="study-chip study-chip--element"
                    onClick={() => go({ kind: "element", id: eid })}
                  >
                    {el.Name}
                    <small>{studyLabel(ELEMENT_KINDS, el.ElementType)}</small>
                  </button>
                );
              })}
              {related.map((r) => (
                <button
                  key={r.BookContentEntryID}
                  type="button"
                  className="study-chip study-chip--link"
                  onClick={() => go({ kind: "node", id: r.BookContentEntryID })}
                >
                  ↔ {nodeLabel(r)}
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {own.length || nested.length ? (
          <section className="dossier-block">
            <h3>
              {messages.studyPoints} ({fa(own.length + nested.length)})
            </h3>
            <ul className="dossier-points">
              {own.map((p) => (
                <PointItem key={`${p.family}:${p.id}`} p={p} showNode={false} />
              ))}
              {nested.map((p) => (
                <PointItem key={`${p.family}:${p.id}`} p={p} />
              ))}
            </ul>
          </section>
        ) : null}
      </article>
    );
  }

  function ElementView({ id }: { id: string }) {
    const el = elementByID.get(id);
    if (!el) return null;
    const linkedPoints = points.filter((p) =>
      linkedIDs(study.links, p.family, p.id, "characters").includes(id),
    );
    const placeIDs = new Set([
      ...linkedIDs(study.links, "characters", id, "entries"),
      ...linkedPoints.map((p) => p.entryID).filter((x): x is string => !!x),
    ]);
    const places = [...placeIDs]
      .map((nid) => tree.byID.get(nid))
      .filter(Boolean) as ContentEntryView[];
    const facts = [
      el.AlternateName,
      el.Age,
      el.Nationality ? countryLabel(el.Nationality) : "",
      el.Residence,
      el.Occupation,
    ].filter(Boolean);
    return (
      <article className="dossier-focus">
        <nav className="dossier-crumbs">
          <button type="button" onClick={() => go(null)}>
            {book.Title}
          </button>
          <span>{messages.studyElements}</span>
        </nav>
        <header className="dossier-focus__head">
          <h2>{el.Name}</h2>
          <div className="study-item__chips">
            <span className="study-chip">{studyLabel(ELEMENT_KINDS, el.ElementType)}</span>
            {facts.map((f, i) => (
              <span key={i} className="study-chip study-chip--muted">
                {f}
              </span>
            ))}
          </div>
        </header>
        {el.Notes ? <p className="dossier-text">{el.Notes}</p> : null}
        {places.length ? (
          <section className="dossier-block">
            <h3>{messages.studyElementPlaces}</h3>
            <div className="study-item__chips">
              {places.map((p) => (
                <button
                  key={p.BookContentEntryID}
                  type="button"
                  className="study-chip study-chip--link"
                  onClick={() => go({ kind: "node", id: p.BookContentEntryID })}
                >
                  {nodeLabel(p)}
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {linkedPoints.length ? (
          <section className="dossier-block">
            <h3>{messages.studyPoints}</h3>
            <ul className="dossier-points">
              {linkedPoints.map((p) => (
                <PointItem key={`${p.family}:${p.id}`} p={p} />
              ))}
            </ul>
          </section>
        ) : null}
      </article>
    );
  }

  const analysis = analysisFields(messages)
    .map(([key, label]) => {
      const map: Record<string, string | undefined> = {
        studyIntro: book.StudyIntro,
        coreIdea: book.CoreIdea,
        plotSummary: book.PlotSummary,
        personalEvaluation: book.PersonalEvaluation,
        studyCritique: book.StudyCritique,
        readerTakeaways: book.ReaderTakeaways,
        lastingImpression: book.LastingImpression,
        studyConclusion: book.StudyConclusion,
      };
      return [label, (map[key] ?? "").trim()] as const;
    })
    .filter(([, v]) => v);
  const [intro, core, summary] = [book.StudyIntro, book.CoreIdea, book.PlotSummary].map(
    (v) => (v ?? "").trim(),
  );

  const elementGroups = ELEMENT_KINDS.map((k) => ({
    kind: k,
    items: study.characters.filter((c) => c.ElementType === k.value),
  })).filter((g) => g.items.length);
  const pointGroups = POINT_KINDS.map((k) => ({
    kind: k,
    items: points.filter((p) => p.type === k.value),
  })).filter((g) => g.items.length);
  const untypedPoints = points.filter((p) => !p.type);

  const empty =
    !study.entries.length &&
    !study.characters.length &&
    !points.length &&
    !analysis.length;

  const focusNode = focus?.kind === "node" ? tree.byID.get(focus.id) : undefined;

  return (
    <div className="dossier">
      <header className="dossier-hero">
        <div className="dossier-hero__main">
          <p className="dossier-hero__eyebrow">{messages.studyDossier}</p>
          <h1 className="dossier-hero__title">{book.Title}</h1>
          {book.Author ? (
            <p className="dossier-hero__author">
              <AuthorLinks names={book.Author} />
            </p>
          ) : null}
          <div className="study-item__chips">
            <span className="study-chip">{statusLabel(book.ReadingStatus, messages)}</span>
            {book.PageCount ? (
              <span className="study-chip study-chip--muted">
                {fa(book.PageCount)} {messages.studyPages}
              </span>
            ) : null}
            {book.ChapterCount ? (
              <span className="study-chip study-chip--muted">
                {fa(book.ChapterCount)} {messages.studyChapterLabel}
              </span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          className="dossier-hero__edit"
          onClick={() => openBook(book.BookID)}
        >
          <Pencil size={15} aria-hidden /> {messages.studyEditInSheet}
        </button>
      </header>
      <dl className="dossier-stats">
        <div>
          <dt>{messages.studyStructure}</dt>
          <dd>{fa(study.entries.length)}</dd>
        </div>
        <div>
          <dt>{messages.studyElements}</dt>
          <dd>{fa(study.characters.length)}</dd>
        </div>
        <div>
          <dt>{messages.studyPoints}</dt>
          <dd>{fa(points.length)}</dd>
        </div>
      </dl>

      {focus ? (
        <button type="button" className="dossier-back" onClick={back}>
          <ArrowRight size={15} aria-hidden /> {messages.studyBack}
        </button>
      ) : null}

      {focusNode ? (
        <NodeView node={focusNode} />
      ) : focus?.kind === "element" ? (
        <ElementView id={focus.id} />
      ) : empty ? (
        <p className="study-empty">{messages.studyNoStudy}</p>
      ) : (
        <>
          {intro || core || summary ? (
            <section className="dossier-section">
              <h2>{messages.studyOverview}</h2>
              {intro ? (
                <div className="dossier-block">
                  <h3>{messages.studyAnalysisIntro}</h3>
                  <p className="dossier-text">{intro}</p>
                </div>
              ) : null}
              {core ? (
                <div className="dossier-block">
                  <h3>{messages.studyAnalysisCore}</h3>
                  <p className="dossier-text">{core}</p>
                </div>
              ) : null}
              {summary ? (
                <div className="dossier-block">
                  <h3>{messages.studyAnalysisSummary}</h3>
                  <p className="dossier-text">{summary}</p>
                </div>
              ) : null}
            </section>
          ) : null}

          {study.entries.length ? (
            <section className="dossier-section">
              <h2>{messages.studyStructure}</h2>
              <Outline parent={null} depth={0} />
            </section>
          ) : null}

          {elementGroups.length ? (
            <section className="dossier-section">
              <h2>{messages.studyElements}</h2>
              {elementGroups.map((g) => (
                <div key={g.kind.value} className="dossier-block">
                  <h3>{g.kind.labelFa}</h3>
                  <div className="study-item__chips">
                    {g.items.map((el) => (
                      <button
                        key={el.BookCharacterID}
                        type="button"
                        className="study-chip study-chip--element"
                        onClick={() => go({ kind: "element", id: el.BookCharacterID })}
                      >
                        {el.Name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          ) : null}

          {points.length ? (
            <section className="dossier-section">
              <h2>{messages.studyPoints}</h2>
              {pointGroups.map((g) => (
                <div key={g.kind.value} className="dossier-block">
                  <h3>
                    {g.kind.labelFa} ({fa(g.items.length)})
                  </h3>
                  <ul className="dossier-points">
                    {g.items.map((p) => (
                      <PointItem key={`${p.family}:${p.id}`} p={p} />
                    ))}
                  </ul>
                </div>
              ))}
              {untypedPoints.length ? (
                <ul className="dossier-points">
                  {untypedPoints.map((p) => (
                    <PointItem key={`${p.family}:${p.id}`} p={p} />
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}

          {analysis.length ? (
            <section className="dossier-section">
              <h2>{messages.studyAnalysis}</h2>
              {analysis.map(([label, value]) => (
                <div key={label} className="dossier-block">
                  <h3>{label}</h3>
                  <p className="dossier-text">{value}</p>
                </div>
              ))}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
