"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";

export function ShelfGridSettings({
  schemeID,
  schemeName,
  gridColumns,
  gridRows,
  useCoverImageOnSpine,
  messages,
}: {
  schemeID: string;
  schemeName: string;
  gridColumns: number;
  gridRows: number;
  useCoverImageOnSpine: boolean;
  messages: Messages;
}) {
  const router = useRouter();
  const [cols, setCols] = useState(gridColumns);
  const [rows, setRows] = useState(gridRows);
  const [coverOnSpine, setCoverOnSpine] = useState(useCoverImageOnSpine);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/schemes/${schemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gridColumns: cols,
          gridRows: rows,
          useCoverImageOnSpine: coverOnSpine,
        }),
      });
      if (!res.ok) {
        setError(messages.schemeCreateError);
        return;
      }
      setSaved(true);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-card">
      <h2 className="settings-card__title">{messages.shelfGridLabel}</h2>
      <p className="settings-card__meta">
        {messages.settingsGridHint} — {schemeName}
      </p>

      <div className="settings-grid-fields">
        <label className="settings-field">
          <Label htmlFor="settings-cols">{messages.shelfGridCols}</Label>
          <select
            id="settings-cols"
            className="scheme-select"
            value={cols}
            disabled={busy}
            onChange={(e) => {
              setCols(Number(e.target.value));
              setSaved(false);
            }}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        <label className="settings-field">
          <Label htmlFor="settings-rows">{messages.shelfGridRows}</Label>
          <select
            id="settings-rows"
            className="scheme-select"
            value={rows}
            disabled={busy}
            onChange={(e) => {
              setRows(Number(e.target.value));
              setSaved(false);
            }}
          >
            <option value={0}>{messages.shelfGridRowsAuto}</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="settings-field settings-field--checkbox" dir="rtl">
        <span className="flex items-center gap-2 text-sm">
          <input
            id="settings-spine-cover"
            type="checkbox"
            checked={coverOnSpine}
            disabled={busy}
            onChange={(e) => {
              setCoverOnSpine(e.target.checked);
              setSaved(false);
            }}
          />
          <Label htmlFor="settings-spine-cover">
            {messages.spineCoverImageLabel}
          </Label>
        </span>
        <span className="settings-card__meta">{messages.spineCoverImageHint}</span>
      </div>

      <div className="settings-card__actions">
        <Button type="button" disabled={busy} onClick={() => void save()}>
          {busy ? messages.settingsSaving : messages.settingsSave}
        </Button>
        {saved ? (
          <span className="settings-saved">{messages.settingsSaved}</span>
        ) : null}
      </div>

      {error ? (
        <p className="scheme-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
