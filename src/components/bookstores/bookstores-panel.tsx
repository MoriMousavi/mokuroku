"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Globe, MapPin, Plus, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImageSlot } from "@/components/ui/image-slot";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthorLinks, BookLink } from "@/components/library/book-links";
import { formatMoneyAmount, rialsToToman } from "@/lib/money";
import { shuffle } from "@/lib/shuffle";
import { cn } from "@/lib/utils";

type BookstoreRow = {
  BookstoreID: string;
  Name: string;
  IsBuiltin: boolean;
  PhotoPath: string | null;
  Address: string;
  IsOnline: boolean;
  CanEdit?: boolean;
};

type StoreBook = {
  BookID: string;
  Title: string;
  Author: string;
  AcquiredDate: string;
  PurchasePriceAmount: number | null;
  PurchasePriceCurrency: string;
};

function totalLabel(list: StoreBook[]): string {
  const sums = new Map<string, number>();
  for (const b of list) {
    const amount = b.PurchasePriceAmount ?? 0;
    if (amount <= 0) continue;
    const cur = (b.PurchasePriceCurrency || "IRR").toUpperCase();
    sums.set(cur, (sums.get(cur) ?? 0) + amount);
  }
  if (sums.size === 0) return "۰ تومان";
  return [...sums.entries()]
    .map(([cur, sum]) =>
      cur === "IRR"
        ? `${formatMoneyAmount(rialsToToman(sum), "fa")} تومان`
        : `${formatMoneyAmount(sum, "fa")} ${cur}`,
    )
    .join(" + ");
}

function KindSwitch({
  online,
  disabled,
  onChange,
}: {
  online: boolean;
  disabled?: boolean;
  onChange: (online: boolean) => void;
}) {
  return (
    <div className="scheme-segment stores__kind" role="radiogroup" aria-label="نوع کتابفروشی">
      {[
        { value: false, label: "حضوری", Icon: MapPin },
        { value: true, label: "آنلاین", Icon: Globe },
      ].map(({ value, label, Icon }) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={online === value}
          disabled={disabled}
          className={cn(
            "scheme-segment__item",
            online === value && "is-active",
          )}
          onClick={() => onChange(value)}
        >
          <Icon size={14} aria-hidden /> {label}
        </button>
      ))}
    </div>
  );
}

function StoreItem({
  row,
  list,
  open,
  onToggle,
  onChanged,
}: {
  row: BookstoreRow;
  list: StoreBook[];
  open: boolean;
  onToggle: () => void;
  onChanged: () => Promise<void>;
}) {
  const [address, setAddress] = useState(row.Address ?? "");
  const [online, setOnline] = useState(row.IsOnline);
  const [photoPath, setPhotoPath] = useState(row.PhotoPath);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoBroken, setPhotoBroken] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setAddress(row.Address ?? "");
    setOnline(row.IsOnline);
    setPhotoPath(row.PhotoPath);
    setPhotoBroken(false);
  }, [row]);

  const canEdit = row.CanEdit !== false;
  const dirty =
    address.trim() !== (row.Address ?? "").trim() || online !== row.IsOnline;

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/bookstores/${row.BookstoreID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: address.trim(), isOnline: online }),
      });
      if (!res.ok) {
        setMessage(
          res.status === 403
            ? "فقط سازندهٔ این کتابفروشی می‌تواند آن را ویرایش کند."
            : "ذخیره انجام نشد.",
        );
        return;
      }
      setMessage("ذخیره شد.");
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file: File) {
    setUploading(true);
    setMessage(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/bookstores/${row.BookstoreID}/photo`, {
        method: "POST",
        body,
      });
      const data = (await res.json()) as { photoPath?: string };
      if (res.ok && data.photoPath) {
        setPhotoPath(data.photoPath);
        await onChanged();
      } else {
        setMessage("آپلود عکس انجام نشد.");
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <li className={cn("stores__item", open && "is-open")}>
      <button
        type="button"
        className="stores__head"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="stores__icon" aria-hidden>
          {photoPath && !photoBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/covers/${photoPath}`}
              alt=""
              onError={() => setPhotoBroken(true)}
            />
          ) : (
            <Store size={18} />
          )}
        </span>
        <span className="stores__title">
          <span className="stores__name">{row.Name}</span>
          <span className="stores__tags">
            <span className="stores__tag stores__tag--kind">
              {row.IsOnline ? (
                <Globe size={12} aria-hidden />
              ) : (
                <MapPin size={12} aria-hidden />
              )}
              {row.IsOnline ? "آنلاین" : "حضوری"}
            </span>
            <span className="stores__tag stores__count">
              {list.length.toLocaleString("fa-IR")} کتاب
            </span>
            <span className="stores__tag stores__total">
              مجموع خرید: {totalLabel(list)}
            </span>
            {row.IsBuiltin ? <span className="stores__badge">پیش‌فرض</span> : null}
          </span>
        </span>
        <ChevronDown size={16} className="stores__chev" aria-hidden />
      </button>
      {open ? (
        <div className="stores__body">
          <div className="stores__edit">
            <ImageSlot
              shape="avatar"
              src={photoPath ? `/api/covers/${photoPath}` : null}
              initial={row.Name}
              busy={uploading}
              busyLabel="در حال آپلود…"
              changeLabel="عکس کتابفروشی"
              disabled={!canEdit}
              onFile={(file) => void uploadPhoto(file)}
            />
            <div className="stores__fields">
              <div className="stores__field">
                <Label>نوع کتابفروشی</Label>
                <KindSwitch
                  online={online}
                  disabled={busy || !canEdit}
                  onChange={setOnline}
                />
              </div>
              <div className="stores__field">
                <Label htmlFor={`store-address-${row.BookstoreID}`}>
                  {online ? "نشانی وب‌سایت" : "آدرس کتابفروشی"}
                </Label>
                <Input
                  id={`store-address-${row.BookstoreID}`}
                  value={address}
                  maxLength={500}
                  disabled={busy || !canEdit}
                  placeholder={
                    online ? "مثلاً نشانی سایت یا صفحهٔ فروشگاه" : "شهر، خیابان، پلاک"
                  }
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className="stores__actions">
                {canEdit ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || !dirty}
                    onClick={() => void save()}
                  >
                    ذخیره
                  </Button>
                ) : (
                  <span className="stores__msg">
                    این کتابفروشی را کاربر دیگری در فهرست مشترک ثبت کرده است؛ فقط سازنده می‌تواند مشخصات آن را ویرایش کند.
                  </span>
                )}
                {message ? <span className="stores__msg">{message}</span> : null}
              </div>
            </div>
          </div>
          {list.length === 0 ? (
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
          )}
        </div>
      ) : null}
    </li>
  );
}

export function BookstoresPanel() {
  const [rows, setRows] = useState<BookstoreRow[] | null>(null);
  const [sort, setSort] = useState<"random" | "name">("random");
  const [booksByStore, setBooksByStore] = useState<Record<string, StoreBook[]>>({});
  const [name, setName] = useState("");
  const [newOnline, setNewOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openID, setOpenID] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const shown = useMemo(() => {
    if (!rows) return null;
    if (sort === "name") {
      return [...rows].sort((a, b) => a.Name.localeCompare(b.Name, "fa"));
    }
    return shuffle(rows);
  }, [rows, sort]);

  async function add() {
    const value = name.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookstores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: value, isOnline: newOnline }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        existing?: boolean;
      };
      if (!res.ok) {
        setError("ثبت کتابفروشی انجام نشد.");
        return;
      }
      setNotice(
        data.existing
          ? "این کتابفروشی از قبل در فهرست مشترک بود؛ همان رکورد برای شما استفاده شد."
          : null,
      );
      setName("");
      setNewOnline(false);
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
        <KindSwitch online={newOnline} disabled={busy} onChange={setNewOnline} />
        <label className="person-sort">
          <span className="sr-only">مرتب‌سازی</span>
          <select
            aria-label="مرتب‌سازی"
            value={sort}
            onChange={(e) => setSort(e.target.value as "random" | "name")}
          >
            <option value="random">تصادفی</option>
            <option value="name">نام</option>
          </select>
        </label>
        <Button type="submit" disabled={busy || !name.trim()}>
          <Plus size={16} aria-hidden /> افزودن
        </Button>
      </form>
      {error ? <p className="book-sheet__inline-error">{error}</p> : null}
      {notice ? <p className="stores__msg">{notice}</p> : null}
      {rows === null ? (
        <p className="study-hits__empty">در حال بارگذاری…</p>
      ) : (
        <ul className="stores__list">
          {(shown ?? []).map((row) => (
            <StoreItem
              key={row.BookstoreID}
              row={row}
              list={booksByStore[row.Name] ?? []}
              open={openID === row.BookstoreID}
              onToggle={() =>
                setOpenID(openID === row.BookstoreID ? null : row.BookstoreID)
              }
              onChanged={load}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
