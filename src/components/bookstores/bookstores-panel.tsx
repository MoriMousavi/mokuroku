"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Plus, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthorLinks, BookLink } from "@/components/library/book-links";
import { cn } from "@/lib/utils";

type BookstoreRow = {
  BookstoreID: string;
  Name: string;
  IsBuiltin: boolean;
  PhotoPath: string | null;
};

type StoreBook = {
  BookID: string;
  Title: string;
  Author: string;
  AcquiredDate: string;
};

export function BookstoresPanel() {
  const [rows, setRows] = useState<BookstoreRow[] | null>(null);
  const [booksByStore, setBooksByStore] = useState<Record<string, StoreBook[]>>({});
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openID, setOpenID] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/bookstores?withBooks=1");
    const data = (await res.json()) as {
      bookstores?: BookstoreRow[];
      booksByStore?: Record<string, StoreBook[]>;
    };
    if (res.ok) {
      setRows(data.bookstores ?? []);
      setBooksByStore(data.booksByStore ?? {});
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function add() {
    const value = name.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookstores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: value }),
      });
      if (!res.ok) {
        setError("ثبت کتابفروشی انجام نشد.");
        return;
      }
      setName("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stores">
      <form
        className="stores__add"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Input
          value={name}
          maxLength={300}
          placeholder="نام کتابفروشی تازه"
          aria-label="نام کتابفروشی تازه"
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" disabled={busy || !name.trim()}>
          <Plus size={16} aria-hidden /> افزودن
        </Button>
      </form>
      {error ? <p className="book-sheet__inline-error">{error}</p> : null}
      {rows === null ? (
        <p className="study-hits__empty">در حال بارگذاری…</p>
      ) : (
        <ul className="stores__list">
          {rows.map((row) => {
            const list = booksByStore[row.Name] ?? [];
            const open = openID === row.BookstoreID;
            return (
              <li key={row.BookstoreID} className={cn("stores__item", open && "is-open")}>
                <button
                  type="button"
                  className="stores__head"
                  aria-expanded={open}
                  onClick={() => setOpenID(open ? null : row.BookstoreID)}
                >
                  <span className="stores__icon" aria-hidden>
                    {row.PhotoPath ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/covers/${row.PhotoPath}`} alt="" />
                    ) : (
                      <Store size={18} />
                    )}
                  </span>
                  <span className="stores__name">{row.Name}</span>
                  {row.IsBuiltin ? <span className="stores__badge">پیش‌فرض</span> : null}
                  <span className="stores__count">
                    {list.length.toLocaleString("fa-IR")} کتاب
                  </span>
                  <ChevronDown size={16} className="stores__chev" aria-hidden />
                </button>
                {open ? (
                  list.length === 0 ? (
                    <p className="stores__empty">هنوز کتابی از این‌جا ثبت نشده است.</p>
                  ) : (
                    <ul className="stores__books">
                      {list.map((b) => (
                        <li key={b.BookID}>
                          <BookLink bookID={b.BookID}>{b.Title}</BookLink>
                          {b.Author ? (
                            <>
                              <span aria-hidden> · </span>
                              <AuthorLinks names={b.Author} />
                            </>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
