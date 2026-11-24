"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { accessLevelLabelFa } from "@/lib/access-labels";
import {
  LIBRARY_ACCESS_LEVELS,
  type LibraryAccessLevel,
} from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";

export function LibraryPrivacySettings({
  libraryID,
  libraryName,
  initialAccess,
  messages,
}: {
  libraryID: string;
  libraryName: string;
  initialAccess: LibraryAccessLevel;
  messages: Messages;
}) {
  const router = useRouter();
  const [access, setAccess] = useState<LibraryAccessLevel>(initialAccess);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/libraries/${libraryID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessLevel: access }),
      });
      if (!res.ok) {
        setError(messages.settingsAccessError);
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
      <h2 className="settings-card__title">{messages.settingsLibraryPrivacy}</h2>
      <p className="settings-card__meta">
        {messages.settingsLibraryPrivacyHint} — {libraryName}
      </p>
      <div className="settings-card__body">
        <Label htmlFor="lib-access">{messages.libraryAccess}</Label>
        <select
          id="lib-access"
          className="scheme-select"
          value={access}
          disabled={busy}
          onChange={(e) => {
            setAccess(e.target.value as LibraryAccessLevel);
            setSaved(false);
          }}
        >
          {LIBRARY_ACCESS_LEVELS.map((level) => (
            <option key={level} value={level}>
              {accessLevelLabelFa(level)}
            </option>
          ))}
        </select>
      </div>
      {error ? <p className="settings-card__error">{error}</p> : null}
      {saved ? (
        <p className="book-sheet__inline-ok">{messages.settingsAccessSaved}</p>
      ) : null}
      <div className="settings-card__actions">
        <Button type="button" disabled={busy} onClick={() => void save()}>
          {busy ? messages.settingsSaving : messages.libraryAccessSave}
        </Button>
      </div>
    </section>
  );
}