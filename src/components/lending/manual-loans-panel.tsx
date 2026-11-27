"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ManualLoanView } from "@/lib/manual-loans";

type BookOption = { BookID: string; Title: string; Author: string };

function formatDate(iso: string | null) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("fa-IR");
  } catch {
    return iso;
  }
}

export function ManualLoansPanel({ books }: { books: BookOption[] }) {
  const [loans, setLoans] = useState<ManualLoanView[]>([]);
  const [bookID, setBookID] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/lending/manual");
    const data = (await res.json()) as { loans?: ManualLoanView[] };
    if (res.ok) setLoans(data.loans ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const active = useMemo(() => loans.filter((l) => !l.ReturnedAt), [loans]);
  const returned = useMemo(() => loans.filter((l) => l.ReturnedAt), [loans]);
  const lentIds = useMemo(() => new Set(active.map((l) => l.BookID)), [active]);

  async function create() {
    setError(null);
    if (!bookID) {
      setError("یک کتاب انتخاب کنید.");
      return;
    }
    if (!name.trim()) {
      setError("نام قرض‌گیرنده را وارد کنید.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/lending/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookID,
          borrowerName: name.trim(),
          borrowerContact: contact.trim() || undefined,
          note: note.trim() || undefined,
          dueAt: dueAt || undefined,
        }),
      });
      if (!res.ok) {
        setError(
          res.status === 409
            ? "این کتاب هم‌اکنون قرض داده شده است."
            : "ثبت قرض انجام نشد.",
        );
        return;
      }
      setBookID("");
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
    return (
      <li key={loan.ManualLoanID} className="lending-card">
        <p className="lending-card__title">{loan.Title}</p>
        <p className="lending-card__meta">
          قرض‌گیرنده: {loan.BorrowerName}
          {loan.BorrowerContact ? (
            <>
              {" "}
              — <span dir="ltr">{loan.BorrowerContact}</span>
            </>
          ) : null}
        </p>
        <p className="lending-card__date">
          از {formatDate(loan.LentAt)}
          {loan.DueAt ? ` — موعد بازگشت: ${formatDate(loan.DueAt)}` : ""}
          {loan.ReturnedAt ? ` — بازگردانده شد: ${formatDate(loan.ReturnedAt)}` : ""}
        </p>
        {loan.Note ? <p className="lending-card__message">{loan.Note}</p> : null}
        <div className="lending-card__actions">
          {loan.ReturnedAt ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void act(loan.ManualLoanID, "reopen")}
            >
              بازگردانی به «قرض‌داده»
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void act(loan.ManualLoanID, "return")}
            >
              کتاب برگشت
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void act(loan.ManualLoanID, "delete")}
          >
            حذف
          </Button>
        </div>
      </li>
    );
  }

  return (
    <div className="tool-panel lending-panel">
      <div className="settings-card">
        <h2 className="settings-card__title">قرض دادن به غیرکاربر</h2>
        <p className="settings-card__hint">
          برای کسی که حساب ندارد؛ فقط نام و راه تماس را ثبت کنید.
        </p>
        <div className="people-create__grid">
          <div className="people-create__wide">
            <Label htmlFor="ml-book">کتاب</Label>
            <select
              id="ml-book"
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
          <div>
            <Label htmlFor="ml-name">نام قرض‌گیرنده</Label>
            <Input
              id="ml-name"
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="ml-contact">تلفن یا راه تماس</Label>
            <Input
              id="ml-contact"
              dir="ltr"
              value={contact}
              maxLength={200}
              onChange={(e) => setContact(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="ml-due">موعد بازگشت (اختیاری)</Label>
            <Input
              id="ml-due"
              type="date"
              dir="ltr"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
            />
          </div>
          <div className="people-create__wide">
            <Label htmlFor="ml-note">یادداشت (اختیاری)</Label>
            <Input
              id="ml-note"
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
        {error ? <p className="settings-card__error">{error}</p> : null}
        <div className="settings-card__actions">
          <Button type="button" disabled={busy} onClick={() => void create()}>
            ثبت قرض
          </Button>
        </div>
      </div>

      <section className="lending-section">
        <header className="lending-section__header">
          <h2 className="lending-section__title">قرض‌داده‌شده به غیرکاربران</h2>
          <span className="lending-section__count">{active.length}</span>
        </header>
        {active.length === 0 ? (
          <p className="explore-empty lending-section__empty">موردی ثبت نشده است.</p>
        ) : (
          <ul className="lending-cards">{active.map(renderLoan)}</ul>
        )}
      </section>

      {returned.length > 0 ? (
        <section className="lending-section">
          <header className="lending-section__header">
            <h2 className="lending-section__title">بازگردانده‌شده</h2>
            <span className="lending-section__count">{returned.length}</span>
          </header>
          <ul className="lending-cards">{returned.map(renderLoan)}</ul>
        </section>
      ) : null}
    </div>
  );
}