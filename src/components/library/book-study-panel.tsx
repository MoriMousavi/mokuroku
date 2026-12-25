"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpenText } from "lucide-react";
import { Label } from "@/components/ui/label";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import { compareIsoDates, inclusiveDaySpan } from "@/lib/dates/jalali";
import type { Messages } from "@/lib/i18n";
import type { BookStudyView } from "@/lib/book-study";
import { toPersianDigits } from "@/lib/persian-digits";
import { cn } from "@/lib/utils";
import { FormButtons, StudySection } from "@/components/study/study-shared";
import { QuickCapture, type CaptureResult } from "@/components/study/study-capture";
import { StructureEditor } from "@/components/study/study-structure";
import { ElementsEditor } from "@/components/study/study-elements";
import { PointsEditor } from "@/components/study/study-points";
import { AnalysisEditor, type AnalysisBook } from "@/components/study/study-analysis";

type StudyBook = AnalysisBook & {
  BookID: string;
  ReadingStatus: string;
  ReadingStartedAt?: string;
  ReadingFinishedAt?: string;
  ReadingProgressPercent?: number;
  QueuePriority: number | null;
};

type UiStatus =
  | "unread"
  | "queued"
  | "reading"
  | "read"
  | "abandoned"
  | "paused"
  | "reread";

const STATUS_ORDER: UiStatus[] = [
  "queued",
  "reading",
  "read",
  "abandoned",
  "paused",
  "reread",
];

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
    case "reread":
      return m.readingStatusReread;
  }
}

function isStudy(data: Partial<BookStudyView>): data is BookStudyView {
  return !!(data.entries && data.notes && data.quotes && data.characters && data.links);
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

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/books/${encodeURIComponent(bookID)}/study`);
        const data = (await res.json()) as Partial<BookStudyView>;
        if (cancelled) return;
        if (!res.ok || !isStudy(data)) {
          setLoadFailed(true);
          return;
        }
        setStudy(data);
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

  async function postStudy(
    body: Record<string, unknown>,
  ): Promise<(BookStudyView & { created?: { entryIDs: string[] } }) | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(bookID)}/study`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as Partial<BookStudyView> & {
        error?: string;
        created?: { entryIDs: string[] };
      };
      if (!res.ok || !isStudy(data)) {
        setError(messages.studyError);
        return null;
      }
      setStudy({
        entries: data.entries,
        notes: data.notes,
        quotes: data.quotes,
        characters: data.characters,
        links: data.links,
      });
      return data;
    } catch {
      setError(messages.studyError);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const studyCall = async (body: Record<string, unknown>) => !!(await postStudy(body));
  const captureCall = async (body: Record<string, unknown>): Promise<CaptureResult> => {
    const data = await postStudy(body);
    return data ? { entryIDs: data.created?.entryIDs ?? [] } : null;
  };

  function confirmDelete(): boolean {
    return window.confirm(messages.studyDeleteConfirm);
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
    if (next === "reread") {
      setStartedAt(todayIso());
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

  async function saveReadingInfo(overrides?: {
    startedAt?: string;
    finishedAt?: string;
  }) {
    const nextStarted = overrides?.startedAt ?? startedAt;
    const nextFinished = overrides?.finishedAt ?? finishedAt;
    if (
      nextStarted &&
      nextFinished &&
      compareIsoDates(nextFinished, nextStarted) < 0
    ) {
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
      } else if (status === "reread") {
        await patchBook({
          readingStatus: "reading",
          readingStartedAt: nextStarted,
          readingFinishedAt: "",
          readingProgressPercent: progress,
          reread: true,
        });
      } else {
        await patchBook({
          readingStatus: status,
          readingStartedAt: nextStarted,
          readingFinishedAt: nextFinished,
          readingProgressPercent: status === "read" ? 100 : progress,
        });
      }
      setReadingMsg(messages.studyReadingSaved);
    });
  }

  const showFinish =
    status === "read" || status === "abandoned" || Boolean(finishedAt);
  const showProgress =
    status === "reading" ||
    status === "reread" ||
    status === "paused" ||
    status === "abandoned";
  const showStart = status !== "unread" && status !== "queued";
  const studyDays =
    startedAt.trim().length > 0
      ? inclusiveDaySpan(startedAt, finishedAt || todayIso())
      : null;

  const loading = loadFailed ? (
    <p className="study-empty">{messages.studyError}</p>
  ) : (
    <p className="study-empty">{messages.studyLoading}</p>
  );

  return (
    <div className="study">
      <div className="study__head">
        <h3 className="study__heading">{messages.studyDossier}</h3>
        <Link className="study__dossier-link" href={`/study/${encodeURIComponent(bookID)}`}>
          <BookOpenText size={15} aria-hidden /> {messages.studyDossierOpen}
        </Link>
      </div>
      {error ? <p className="book-sheet__inline-error">{error}</p> : null}

      <StudySection title={messages.studyReadingInfo} defaultOpen>
        <fieldset className="save-lock" disabled={busy}>
          <div className="study-status" role="radiogroup" aria-label={messages.bookReadingStatus}>
            {STATUS_ORDER.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={status === s}
                disabled={busy}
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
                    disabled={busy}
                    onChange={(next) => {
                      const end =
                        next && compareIsoDates(todayIso(), next) >= 0
                          ? todayIso()
                          : finishedAt;
                      setStartedAt(next);
                      if (end !== finishedAt) setFinishedAt(end);
                      void saveReadingInfo({
                        startedAt: next,
                        finishedAt: end,
                      });
                    }}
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
                    disabled={busy}
                    onChange={(next) => {
                      setFinishedAt(next);
                      void saveReadingInfo({ finishedAt: next });
                    }}
                    placeholder={messages.bookDatePlaceholder}
                    clearLabel={messages.bookDateClear}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          {studyDays != null ? (
            <p className="study-duration">
              {messages.studyDuration}: {toPersianDigits(studyDays)}{" "}
              {messages.studyDurationDays}
            </p>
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
                disabled={busy}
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
        </fieldset>
      </StudySection>

      <StudySection title={messages.studyCapture}>
        {study ? (
          <QuickCapture
            messages={messages}
            study={study}
            busy={busy}
            capture={captureCall}
          />
        ) : (
          loading
        )}
      </StudySection>

      <StudySection title={messages.studyStructure} count={study?.entries.length}>
        {study ? (
          <StructureEditor
            messages={messages}
            study={study}
            busy={busy}
            call={studyCall}
            confirmDelete={confirmDelete}
          />
        ) : (
          loading
        )}
      </StudySection>

      <StudySection title={messages.studyElements} count={study?.characters.length}>
        {study ? (
          <ElementsEditor
            messages={messages}
            study={study}
            busy={busy}
            call={studyCall}
            confirmDelete={confirmDelete}
          />
        ) : (
          loading
        )}
      </StudySection>

      <StudySection
        title={messages.studyPoints}
        count={study ? study.notes.length + study.quotes.length : undefined}
      >
        {study ? (
          <PointsEditor
            messages={messages}
            study={study}
            busy={busy}
            call={studyCall}
            confirmDelete={confirmDelete}
          />
        ) : (
          loading
        )}
      </StudySection>

      <StudySection title={messages.studyAnalysis}>
        <AnalysisEditor
          book={book}
          messages={messages}
          busy={busy}
          onSave={(body) => runBook(() => patchBook(body))}
        />
      </StudySection>
    </div>
  );
}
