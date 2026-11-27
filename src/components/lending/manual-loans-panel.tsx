"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, Phone, RotateCcw, Trash2, Undo2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntityThumb } from "@/components/ui/entity-thumb";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ManualLoanDirection, ManualLoanView } from "@/lib/manual-loans";
import { cn } from "@/lib/utils";

type BookOption = { BookID: string; Title: string; Author: string };

const DAY_MS = 24 * 60 * 60 * 1000;

function formatDate(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("fa-IR");
}

function dueState(loan: ManualLoanView): { label: string; tone: "ok" | "soon" | "late" } | null {
  if (!loan.DueAt || loan.ReturnedAt) return null;
  const due = new Date(loan.DueAt).getTime();
  if (Number.isNaN(due)) return null;
  const days = Math.ceil((due - Date.now()) / DAY_MS);
  if (days < 0) return { label: `${(-days).toLocaleString("fa-IR")} روز دیر`, tone: "late" };
  if (days === 0) return { label: "موعد امروز", tone: "soon" };
  return {
    label: `${days.toLocaleString("fa-IR")} روز مانده`,
    tone: days <= 3 ? "soon" : "ok",
  };
}

const TEXT = {
  out: {
    formTitle: "قرض دادن به مهمان",
    formHint: "برای کسی که حساب ندارد؛ فقط نام و راه تماس کافی است.",
    person: "نام قرض‌گیرنده",
    personRole: "قرض‌گیرنده",
    submit: "ثبت قرض",
    activeTitle: "پیش مهمان‌ها",
    returnAction: "کتاب برگشت",
    empty: "کتابی پیش مهمان‌ها نیست.",
  },
  in: {
    formTitle: "قرض گرفتن از مهمان",
    formHint: "کتابی که از کسی بدون حساب گرفته‌اید؛ تا یادتان بماند پس بدهید.",
    person: "نام صاحب کتاب",
    personRole: "صاحب کتاب",
    submit: "ثبت قرض گرفته‌شده",
    activeTitle: "پیش من (از مهمان‌ها)",
    returnAction: "پس دادم",
    empty: "کتابی از مهمان‌ها پیش شما نیست.",
  },
} as const;

export function ManualLoansPanel({
  direction,
  books,
}: {
  direction: ManualLoanDirection;
  books: BookOption[];
}) {
  const text = TEXT[direction];
  const [loans, setLoans] = useState<ManualLoanView[]>([]);
  const [bookID, setBookID] = useState("");
  const [bookTitle, setBookTitle] = useState("");
  const [bookAuthor, setBookAuthor] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/lending/manual?direction=${direction}`);
    const data = (await res.json()) as { loans?: ManualLoanView[] };
    if (res.ok) setLoans(data.loans ?? []);
  }, [direction]);

  useEffect(() => {
    void load();
  }, [load]);

  const active = useMemo(() => loans.filter((l) => !l.ReturnedAt), [loans]);
  const returned = useMemo(() => loans.filter((l) => l.ReturnedAt), [loans]);
  const lentIds = useMemo(
    () => new Set(direction === "out" ? active.map((l) => l.BookID) : []),
    [active, direction],
  );

  async function create() {
    setError(null);
    if (direction === "out" && !bookID) {
      setError("یک کتاب انتخاب کنید.");
      return;
    }
    if (direction === "in" && !bookTitle.trim()) {
      setError("عنوان کتاب را بنویسید.");
      return;
    }
    if (!name.trim()) {
      setError(`${text.person} را وارد کنید.`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/lending/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Direction: direction,
          BookID: direction === "out" ? bookID : undefined,
          BookTitle: direction === "in" ? bookTitle.trim() : undefined,
          BookAuthor: direction === "in" ? bookAuthor.trim() || undefined : undefined,
          PersonName: name.trim(),
          PersonContact: contact.trim() || undefined,
          Note: note.trim() || undefined,
          DueAt: dueAt || undefined,
        }),
      });
      if (!res.ok) {
        setError(
          res.status === 409 ? "این کتاب هم‌اکنون قرض داده شده است." : "ثبت انجام نشد.",
        );
        return;
      }
      setBookID("");
      setBookTitle("");
      setBookAuthor("");
      setName("");
      setContact("");
      setNote("");
      setDueAt("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function act(loanID: string, action: "return" | "reopen" | "delete") {
    if (action === "delete" && !window.confirm("این مورد حذف شود؟")) return;
    setBusy(true);
    try {
      await fetch(`/api/lending/manual/${loanID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  function renderLoan(loan: ManualLoanView) {
    const due = dueState(loan);
    const tel = loan.PersonContact.replace(/[^\d+]/g, "");
    return (
      <li
        key={loan.ManualLoanID}
        className={cn("loan-card", loan.ReturnedAt && "is-returned", due?.tone === "late" && "is-late")}
      >
        <div className="loan-card__cover">
          <EntityThumb
            kind="book"
            name={loan.Title}
            path={loan.CoverPath}
            coverColor={loan.CoverColor}
            size="md"
          />
        </div>
        <div className="loan-card__body">
          <div className="loan-card__top">
            <div className="loan-card__titles">
              <p className="loan-card__title">{loan.Title}</p>
              {loan.Author ? <p className="loan-card__author">{loan.Author}</p> : null}
            </div>
            {loan.ReturnedAt ? (
              <span className="loan-card__badge is-done">برگشت خورده</span>
            ) : due ? (
              <span className={cn("loan-card__badge", `is-${due.tone}`)}>{due.label}</span>
            ) : null}
          </div>

          <div className="loan-card__person">
            <span className="loan-card__avatar" aria-hidden>
              <UserRound size={15} />
            </span>
            <span className="loan-card__person-text">
              <span className="loan-card__role">{text.personRole}</span>
              <strong>{loan.PersonName}</strong>
            </span>
            {loan.PersonContact ? (
              tel.length >= 5 ? (
                <a className="loan-card__contact" href={`tel:${tel}`} dir="ltr">
                  <Phone size={13} aria-hidden />
                  {loan.PersonContact}
                </a>
              ) : (
                <span className="loan-card__contact" dir="auto">
                  {loan.PersonContact}
                </span>
              )
            ) : null}
          </div>

          <p className="loan-card__dates">
            <CalendarClock size={14} aria-hidden />
            <span>از {formatDate(loan.LentAt)}</span>
            {loan.DueAt ? <span>· موعد {formatDate(loan.DueAt)}</span> : null}
            {loan.ReturnedAt ? <span>· برگشت {formatDate(loan.ReturnedAt)}</span> : null}
          </p>

          {loan.Note ? <p className="loan-card__note">{loan.Note}</p> : null}

          <div className="loan-card__actions">
            {loan.ReturnedAt ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void act(loan.ManualLoanID, "reopen")}
              >
                <RotateCcw size={15} aria-hidden />
                هنوز برنگشته
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void act(loan.ManualLoanID, "return")}
              >
                <Undo2 size={15} aria-hidden />
                {text.returnAction}
              </Button>
            )}
            <button
              type="button"
              className="loan-card__delete"
              aria-label="حذف"
              title="حذف"
              disabled={busy}
              onClick={() => void act(loan.ManualLoanID, "delete")}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </li>
    );
  }

  return (
    <div className="tool-panel lending-panel">
      <div className="settings-card loan-form">
        <h2 className="settings-card__title">{text.formTitle}</h2>
        <p className="settings-card__hint">{text.formHint}</p>
        <div className="people-create__grid">
          {direction === "out" ? (
            <div className="people-create__wide">
              <Label htmlFor={`ml-book-${direction}`}>کتاب</Label>
              <select
                id={`ml-book-${direction}`}
                className="scheme-select"
                value={bookID}
                onChange={(e) => setBookID(e.target.value)}
              >
                <option value="">انتخاب کتاب…</option>
                {books.map((b) => (
                  <option key={b.BookID} value={b.BookID} disabled={lentIds.has(b.BookID)}>
                    {b.Title}
                    {b.Author ? ` — ${b.Author}` : ""}
                    {lentIds.has(b.BookID) ? " (قرض داده شده)" : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div>
                <Label htmlFor="ml-title-in">عنوان کتاب</Label>
                <Input
                  id="ml-title-in"
                  value={bookTitle}
                  maxLength={300}
                  onChange={(e) => setBookTitle(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="ml-author-in">نویسنده (اختیاری)</Label>
                <Input
                  id="ml-author-in"
                  value={bookAuthor}
                  maxLength={300}
                  onChange={(e) => setBookAuthor(e.target.value)}
                />
              </div>
            </>
          )}
          <div>
            <Label htmlFor={`ml-name-${direction}`}>{text.person}</Label>
            <Input
              id={`ml-name-${direction}`}
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor={`ml-contact-${direction}`}>تلفن یا راه تماس</Label>
            <Input
              id={`ml-contact-${direction}`}
              dir="ltr"
              inputMode="tel"
              value={contact}
              maxLength={200}
              onChange={(e) => setContact(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor={`ml-due-${direction}`}>موعد بازگشت (اختیاری)</Label>
            <Input
              id={`ml-due-${direction}`}
              type="date"
              dir="ltr"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
            />
          </div>
          <div className="people-create__wide">
            <Label htmlFor={`ml-note-${direction}`}>یادداشت (اختیاری)</Label>
            <Input
              id={`ml-note-${direction}`}
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
        {error ? <p className="settings-card__error">{error}</p> : null}
        <div className="settings-card__actions">
          <Button type="button" disabled={busy} onClick={() => void create()}>
            {text.submit}
          </Button>
        </div>
      </div>

      <section className="lending-section">
        <header className="lending-section__header">
          <h2 className="lending-section__title">{text.activeTitle}</h2>
          <span className="lending-section__count">{active.length}</span>
        </header>
        {active.length === 0 ? (
          <p className="explore-empty lending-section__empty">{text.empty}</p>
        ) : (
          <ul className="loan-cards">{active.map(renderLoan)}</ul>
        )}
      </section>

      {returned.length > 0 ? (
        <section className="lending-section">
          <header className="lending-section__header">
            <h2 className="lending-section__title">برگشت‌خورده</h2>
            <span className="lending-section__count">{returned.length}</span>
          </header>
          <ul className="loan-cards">{returned.map(renderLoan)}</ul>
        </section>
      ) : null}
    </div>
  );
}
