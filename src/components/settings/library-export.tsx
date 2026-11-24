"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";

export function LibraryExport({
  libraryID,
  libraryName,
  messages,
}: {
  libraryID: string;
  libraryName: string;
  messages: Messages;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/libraries/${encodeURIComponent(libraryID)}/export`,
      );
      if (!res.ok) {
        setError(messages.exportError);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `mokuroku-${libraryName || "library"}-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError(messages.exportError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-card" aria-labelledby="export-title">
      <h2 id="export-title" className="settings-card__title">
        {messages.exportTitle}
      </h2>
      <p className="settings-card__body">{messages.exportBody}</p>
      <Button type="button" disabled={busy} onClick={() => void download()}>
        {busy ? messages.exporting : messages.exportDownload}
      </Button>
      {error ? <p className="settings-card__error">{error}</p> : null}
    </section>
  );
}
