"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  BOOK_EXCEL_FIELDS,
  type BookExcelFieldKey,
} from "@/lib/book-excel-fields";
import type { Messages } from "@/lib/i18n";

export function BookExcelTransfer({ messages }: { messages: Messages }) {
  const allKeys = useMemo(
    () => BOOK_EXCEL_FIELDS.map((field) => field.Key),
    [],
  );
  const [selected, setSelected] = useState<BookExcelFieldKey[]>(allKeys);
  const [busy, setBusy] = useState<"download" | "upload" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);

  const allSelected = selected.length === allKeys.length;

  function toggleField(key: BookExcelFieldKey) {
    setSelected((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  function toggleAll() {
    setSelected(allSelected ? [] : allKeys);
  }

  async function download() {
    if (selected.length === 0) {
      setError(messages.excelNeedFields);
      return;
    }
    setBusy("download");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/books/excel?Fields=${encodeURIComponent(selected.join(","))}`,
      );
      if (!res.ok) {
        setError(messages.excelDownloadError);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `mokuroku-books-${stamp}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError(messages.excelDownloadError);
    } finally {
      setBusy(null);
    }
  }

  async function upload() {
    if (!file) {
      setError(messages.excelNeedFile);
      return;
    }
    setBusy("upload");
    setError(null);
    setNotice(null);
    try {
      const body = new FormData();
      body.set("File", file);
      const res = await fetch("/api/books/excel", { method: "POST", body });
      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            UpdatedCount?: number;
            CreatedCount?: number;
            UnchangedCount?: number;
            SkippedCount?: number;
            Messages?: string[];
            error?: string;
          }
        | null;
      if (!res.ok || !data?.ok) {
        const code = data?.error;
        setError(
          code === "invalid_file" ||
            code === "missing_headers" ||
            code === "empty_sheet"
            ? messages.excelInvalidFile
            : code === "forbidden"
              ? messages.excelUploadForbidden
              : code === "file_too_large"
                ? messages.excelUploadTooLarge
                : code === "rate_limited"
                  ? messages.excelUploadRateLimited
                  : messages.excelUploadError,
        );
        return;
      }
      const parts = [
        `${messages.excelUpdated}: ${data.UpdatedCount ?? 0}`,
        `${messages.excelCreated}: ${data.CreatedCount ?? 0}`,
        `${messages.excelUnchanged}: ${data.UnchangedCount ?? 0}`,
      ];
      if ((data.SkippedCount ?? 0) > 0) {
        parts.push(`${messages.excelSkipped}: ${data.SkippedCount}`);
      }
      const extra = (data.Messages ?? []).slice(0, 4).join(" ");
      setNotice(extra ? `${parts.join(" · ")} — ${extra}` : parts.join(" · "));
    } catch {
      setError(messages.excelUploadError);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="settings-card" aria-labelledby="excel-title" dir="rtl">
      <h2 id="excel-title" className="settings-card__title">
        {messages.excelTitle}
      </h2>
      <p className="settings-card__body">{messages.excelBody}</p>

      <div className="excel-fields__toolbar">
        <label className="excel-fields__select-all">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleAll}
          />
          <span>{messages.excelSelectAll}</span>
        </label>
      </div>

      <ul className="excel-fields" aria-label={messages.excelFieldsLabel}>
        {BOOK_EXCEL_FIELDS.map((field) => (
          <li key={field.Key}>
            <label>
              <input
                type="checkbox"
                checked={selected.includes(field.Key)}
                onChange={() => toggleField(field.Key)}
              />
              <span>{field.LabelFa}</span>
            </label>
          </li>
        ))}
      </ul>

      <div className="settings-card__actions">
        <Button
          type="button"
          disabled={busy !== null}
          onClick={() => void download()}
        >
          {busy === "download" ? messages.excelDownloading : messages.excelDownload}
        </Button>
      </div>

      <div className="excel-upload">
        <label className="excel-upload__label" htmlFor="excel-file">
          {messages.excelUploadLabel}
        </label>
        <input
          id="excel-file"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <p className="settings-card__meta">{messages.excelUploadHint}</p>
        <Button
          type="button"
          variant="outline"
          disabled={busy !== null}
          onClick={() => void upload()}
        >
          {busy === "upload" ? messages.excelUploading : messages.excelUpload}
        </Button>
      </div>

      {error ? <p className="settings-card__error">{error}</p> : null}
      {notice ? <p className="settings-saved">{notice}</p> : null}
    </section>
  );
}
