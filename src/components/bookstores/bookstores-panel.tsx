"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Globe, MapPin, Plus, Store } from "lucide-react";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { Button } from "@/components/ui/button";
import { BookRating } from "@/components/ui/book-rating";
import { ImageSlot } from "@/components/ui/image-slot";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthorLinks, BookLink } from "@/components/library/book-links";
import { formatMoneyAmount, rialsToToman } from "@/lib/money";
import { formatRatingDisplay, normalizeRating } from "@/lib/rating";
import { shuffle } from "@/lib/shuffle";
import { cn } from "@/lib/utils";

type BookstoreRow = {
  BookstoreID: string;
  Name: string;
  IsBuiltin: boolean;
  PhotoPath: string | null;
  Address: string;
  Notes?: string;
  IsOnline: boolean;
  IsInPerson?: boolean;
  UserRating?: number | null;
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

type ChannelFlags = { online: boolean; inPerson: boolean };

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

function rowChannels(row: BookstoreRow): ChannelFlags {
  const online = row.IsOnline === true;
  const inPerson =
    row.IsInPerson !== undefined ? row.IsInPerson === true : !online;
  if (!online && !inPerson) return { online: false, inPerson: true };
  return { online, inPerson };
}

/** Multi-select: حضوری and آنلاین can both be on. */
function KindSwitch({
  value,
  disabled,
  onChange,
}: {
  value: ChannelFlags;
  disabled?: boolean;
  onChange: (next: ChannelFlags) => void;
}) {
  function toggle(key: keyof ChannelFlags) {
    const next = { ...value, [key]: !value[key] };
    if (!next.online && !next.inPerson) return;
    onChange(next);
  }

  return (
    <div
      className="scheme-segment stores__kind"
      role="group"
      aria-label="نوع کتابفروشی"
    >
      {(
        [
          { key: "inPerson" as const, label: "حضوری", Icon: MapPin },
          { key: "online" as const, label: "آنلاین", Icon: Globe },
        ] as const
      ).map(({ key, label, Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value[key]}
          disabled={disabled}
          className={cn(
            "scheme-segment__item",
            value[key] && "is-active",
          )}
          onClick={() => toggle(key)}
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
  onClose,
  onChanged,
}: {
  row: BookstoreRow;
  list: StoreBook[];
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const channels = rowChannels(row);
  const [address, setAddress] = useState(row.Address ?? "");
  const [notes, setNotes] = useState(row.Notes ?? "");
  const [kind, setKind] = useState<ChannelFlags>(channels);
  const [rating, setRating] = useState<number | null>(row.UserRating ?? null);
  const [photoPath, setPhotoPath] = useState(row.PhotoPath);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoBroken, setPhotoBroken] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setAddress(row.Address ?? "");
    setNotes(row.Notes ?? "");
    setKind(rowChannels(row));
    setRating(row.UserRating ?? null);
    setPhotoPath(row.PhotoPath);
    setPhotoBroken(false);
  }, [row]);

  const canEdit = row.CanEdit !== false;
  const dirty =
    address.trim() !== (row.Address ?? "").trim() ||
    notes.trim() !== (row.Notes ?? "").trim() ||
    kind.online !== channels.online ||
    kind.inPerson !== channels.inPerson ||
    normalizeRating(rating) !== normalizeRating(row.UserRating ?? null);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const body = canEdit
        ? {
            address: address.trim(),
            notes: notes.trim(),
            isOnline: kind.online,
            isInPerson: kind.inPerson,
            userRating: normalizeRating(rating),
          }
        : {
            notes: notes.trim(),
            userRating: normalizeRating(rating),
          };
      const res = await fetch(`/api/bookstores/${row.BookstoreID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setMessage(
          res.status === 403
            ? "فقط سازندهٔ این کتابفروشی می‌تواند آن را ویرایش کند."
            : res.status === 400
              ? "حداقل یکی از حضوری یا آنلاین را انتخاب کنید."
              : "ذخیره انجام نشد.",
        );
        return;
      }
      await onChanged();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function saveRating(next: number | null) {
    setRating(next);
    const res = await fetch(`/api/bookstores/${row.BookstoreID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userRating: normalizeRating(next) }),
    });
    if (res.ok) await onChanged();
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

  const addressLabel =
    kind.online && kind.inPerson
      ? "آدرس / نشانی"
      : kind.online
        ? "نشانی وب‌سایت"
        : "آدرس کتابفروشی";
  const ratingLabel = formatRatingDisplay(row.UserRating, "fa");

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
          <span className="stores__name-row">
            <span className="stores__name">{row.Name}</span>
            <BookCountBadge count={list.length} label="کتاب" />
            {ratingLabel ? (
              <span className="directory-card__badge">{ratingLabel}</span>
            ) : null}
          </span>
          <span className="stores__tags">
            {channels.inPerson ? (
              <span className="stores__tag stores__tag--kind">
                <MapPin size={12} aria-hidden />
                حضوری
              </span>
            ) : null}
            {channels.online ? (
              <span className="stores__tag stores__tag--kind">
                <Globe size={12} aria-hidden />
                آنلاین
              </span>
            ) : null}
            <span className="stores__tag stores__total">
              مجموع خرید: {totalLabel(list)}
            </span>
            {row.IsBuiltin ? (
              <span className="stores__badge">پیش‌فرض</span>
            ) : null}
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
                <Label>امتیاز</Label>
                <BookRating
                  value={row.UserRating ?? null}
                  clearLabel="بدون امتیاز"
                  onChange={(next) => void saveRating(next)}
                />
              </div>
              <div className="stores__field">
                <Label>نوع کتابفروشی</Label>
                <KindSwitch
                  value={kind}
                  disabled={busy || !canEdit}
                  onChange={setKind}
                />
              </div>
              <div className="stores__field">
                <Label htmlFor={`store-address-${row.BookstoreID}`}>
                  {addressLabel}
                </Label>
                <Input
                  id={`store-address-${row.BookstoreID}`}
                  value={address}
                  maxLength={500}
                  disabled={busy || !canEdit}
                  placeholder={
                    kind.online && !kind.inPerson
                      ? "مثلاً نشانی سایت یا صفحهٔ فروشگاه"
                      : "شهر، خیابان، پلاک"
                  }
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className="stores__field">
                <Label htmlFor={`store-notes-${row.BookstoreID}`}>یادداشت</Label>
                <Input
                  id={`store-notes-${row.BookstoreID}`}
                  value={notes}
                  maxLength={2000}
                  disabled={busy}
                  onChange={(e) => setNotes(e.target.value)}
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
                    این کتابفروشی را کاربر دیگری در فهرست مشترک ثبت کرده است؛ فقط
                    سازنده می‌تواند مشخصات آن را ویرایش کند. امتیاز و یادداشت
                    شخصی شما ذخیره می‌شود.
                  </span>
                )}
                {!canEdit ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      busy ||
                      notes.trim() === (row.Notes ?? "").trim()
                    }
                    onClick={() => void save()}
                  >
                    ذخیره یادداشت
                  </Button>
                ) : null}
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

function emptyCreateForm() {
  return {
    name: "",
    address: "",
    notes: "",
    rating: null as number | null,
    kind: { online: false, inPerson: true } as ChannelFlags,
    photoFile: null as File | null,
    photoPreview: null as string | null,
  };
}

export function BookstoresPanel() {
  const [rows, setRows] = useState<BookstoreRow[] | null>(null);
  const [sort, setSort] = useState<"random" | "name">("random");
  const [query, setQuery] = useState("");
  const [booksByStore, setBooksByStore] = useState<Record<string, StoreBook[]>>(
    {},
  );
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyCreateForm);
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

  useEffect(() => {
    return () => {
      if (form.photoPreview) URL.revokeObjectURL(form.photoPreview);
    };
  }, [form.photoPreview]);

  const shown = useMemo(() => {
    if (!rows) return null;
    const q = query.trim().toLocaleLowerCase("fa");
    const filtered = q
      ? rows.filter((r) => r.Name.toLocaleLowerCase("fa").includes(q))
      : rows;
    if (sort === "name") {
      return [...filtered].sort((a, b) => a.Name.localeCompare(b.Name, "fa"));
    }
    return shuffle(filtered);
  }, [rows, sort, query]);

  function resetCreate() {
    if (form.photoPreview) URL.revokeObjectURL(form.photoPreview);
    setForm(emptyCreateForm());
    setShowCreate(false);
    setError(null);
  }

  async function createBookstore() {
    const value = form.name.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/bookstores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: value,
          address: form.address.trim() || undefined,
          notes: form.notes.trim() || undefined,
          isOnline: form.kind.online,
          isInPerson: form.kind.inPerson,
          userRating: normalizeRating(form.rating),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        existing?: boolean;
        error?: string;
        bookstore?: BookstoreRow;
      };
      if (!res.ok) {
        setError(
          data.error === "channel_required"
            ? "حداقل یکی از حضوری یا آنلاین را انتخاب کنید."
            : "ثبت کتابفروشی انجام نشد.",
        );
        return;
      }

      const id = data.bookstore?.BookstoreID;
      if (id && form.photoFile) {
        const body = new FormData();
        body.append("file", form.photoFile);
        await fetch(`/api/bookstores/${id}/photo`, {
          method: "POST",
          body,
        });
      }

      setNotice(
        data.existing
          ? "این کتابفروشی از قبل در فهرست مشترک بود؛ همان رکورد برای شما استفاده شد."
          : null,
      );
      resetCreate();
      await load();
      setOpenID(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stores">
      <div className="stores__toolbar">
        <Input
          value={query}
          maxLength={300}
          placeholder="جستجوی کتابفروشی"
          aria-label="جستجوی کتابفروشی"
          onChange={(e) => setQuery(e.target.value)}
        />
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
        <Button
          type="button"
          onClick={() => {
            setShowCreate(true);
            setError(null);
            setNotice(null);
          }}
        >
          <Plus size={16} aria-hidden /> افزودن کتابفروشی
        </Button>
      </div>

      {showCreate ? (
        <form
          className="stores__create settings-card"
          onSubmit={(e) => {
            e.preventDefault();
            void createBookstore();
          }}
        >
          <h2 className="settings-card__title">ثبت کتابفروشی</h2>
          <div className="stores__create-grid">
            <div className="stores__field">
              <Label htmlFor="store-create-name">نام کتابفروشی</Label>
              <Input
                id="store-create-name"
                value={form.name}
                maxLength={300}
                disabled={busy}
                autoFocus
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>
            <div className="stores__field">
              <Label>نوع کتابفروشی</Label>
              <KindSwitch
                value={form.kind}
                disabled={busy}
                onChange={(kind) => setForm((f) => ({ ...f, kind }))}
              />
            </div>
            <div className="stores__field stores__field--wide">
              <Label htmlFor="store-create-address">آدرس / نشانی</Label>
              <Input
                id="store-create-address"
                value={form.address}
                maxLength={500}
                disabled={busy}
                placeholder={
                  form.kind.online && !form.kind.inPerson
                    ? "مثلاً نشانی سایت یا صفحهٔ فروشگاه"
                    : "شهر، خیابان، پلاک"
                }
                onChange={(e) =>
                  setForm((f) => ({ ...f, address: e.target.value }))
                }
              />
            </div>
            <div className="stores__field stores__field--wide">
              <Label htmlFor="store-create-notes">یادداشت</Label>
              <Input
                id="store-create-notes"
                value={form.notes}
                maxLength={2000}
                disabled={busy}
                onChange={(e) =>
                  setForm((f) => ({ ...f, notes: e.target.value }))
                }
              />
            </div>
            <div className="stores__field stores__field--wide">
              <Label>امتیاز</Label>
              <BookRating
                value={form.rating}
                clearLabel="بدون امتیاز"
                disabled={busy}
                onChange={(rating) => setForm((f) => ({ ...f, rating }))}
              />
            </div>
            <div className="stores__field">
              <Label>عکس کتابفروشی</Label>
              <ImageSlot
                shape="avatar"
                src={form.photoPreview}
                initial={form.name}
                busy={busy}
                changeLabel="انتخاب عکس"
                onFile={(file) => {
                  if (form.photoPreview) URL.revokeObjectURL(form.photoPreview);
                  setForm((f) => ({
                    ...f,
                    photoFile: file,
                    photoPreview: URL.createObjectURL(file),
                  }));
                }}
              />
            </div>
          </div>
          {error ? <p className="book-sheet__inline-error">{error}</p> : null}
          <div className="settings-card__actions">
            <Button
              type="submit"
              disabled={busy || !form.name.trim()}
            >
              {busy ? "در حال ثبت…" : "ثبت کتابفروشی"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={resetCreate}
            >
              انصراف
            </Button>
          </div>
        </form>
      ) : null}

      {notice ? <p className="stores__msg">{notice}</p> : null}
      {rows === null ? (
        <p className="study-hits__empty">در حال بارگذاری…</p>
      ) : shown && shown.length === 0 ? (
        <p className="explore-empty">
          {query.trim()
            ? "کتابفروشی با این جستجو پیدا نشد."
            : "هنوز کتابفروشی ثبت نشده است."}
        </p>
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
              onClose={() => setOpenID(null)}
              onChanged={load}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
