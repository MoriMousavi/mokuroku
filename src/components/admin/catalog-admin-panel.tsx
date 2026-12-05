"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Messages } from "@/lib/i18n";

type ChangeRow = {
  ChangeRequestID: string;
  EntityKind: string;
  EntityID: string | null;
  Action: string;
  PayloadJson: string;
  SubmittedByUserID: string;
  CreatedDateTime: string;
};

type DeathRow = {
  PersonID: string;
  Name: string;
  BirthYearGregorian: number | null;
  DeathDate: string;
};

export function CatalogAdminPanel({ messages }: { messages: Messages }) {
  const [items, setItems] = useState<ChangeRow[]>([]);
  const [deathRows, setDeathRows] = useState<DeathRow[]>([]);
  const [years, setYears] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      fetch("/api/admin/catalog-changes"),
      fetch("/api/admin/death-years"),
    ]);
    const ad = (await a.json()) as { items?: ChangeRow[] };
    const bd = (await b.json()) as { people?: DeathRow[] };
    if (a.ok) setItems(ad.items ?? []);
    if (b.ok) setDeathRows(bd.people ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(id: string, decision: "approved" | "rejected") {
    setBusy(true);
    try {
      await fetch(`/api/admin/catalog-changes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function saveDeathYears() {
    const updates = Object.entries(years)
      .map(([personID, raw]) => ({
        personID,
        deathYearGregorian: Number(raw.trim()),
      }))
      .filter((u) => Number.isInteger(u.deathYearGregorian) && u.deathYearGregorian > 0);
    if (updates.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/death-years", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates }),
      });
      const data = (await res.json()) as { saved?: number };
      if (res.ok) {
        setNotice(`${data.saved ?? 0}`);
        setYears({});
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="directory-panel" dir="rtl">
      <section className="directory-create">
        <h2 className="directory-create__title">{messages.adminCatalogTitle}</h2>
        {items.length === 0 ? (
          <p className="directory-empty">{messages.adminCatalogEmpty}</p>
        ) : (
          <ul className="admin-queue">
            {items.map((item) => (
              <li key={item.ChangeRequestID} className="admin-queue__item">
                <p>
                  <strong>{item.EntityKind}</strong> · {item.Action}
                  {item.EntityID ? ` · ${item.EntityID.slice(0, 8)}…` : ""}
                </p>
                <pre className="admin-queue__payload">{item.PayloadJson}</pre>
                <div className="directory-create__actions">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void review(item.ChangeRequestID, "approved")}
                  >
                    {messages.adminCatalogApprove}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void review(item.ChangeRequestID, "rejected")}
                  >
                    {messages.adminCatalogReject}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="directory-create">
        <h2 className="directory-create__title">
          {messages.adminDeathYearsTitle}
        </h2>
        <p className="directory-panel__hint">{messages.adminDeathYearsHint}</p>
        {deathRows.length === 0 ? (
          <p className="directory-empty">{messages.adminDeathYearsEmpty}</p>
        ) : (
          <ul className="admin-queue">
            {deathRows.map((row) => (
              <li key={row.PersonID} className="admin-queue__item admin-queue__death">
                <span>
                  {row.Name}
                  {row.BirthYearGregorian != null
                    ? ` (${row.BirthYearGregorian})`
                    : ""}
                </span>
                <Input
                  value={years[row.PersonID] ?? ""}
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={4}
                  placeholder="YYYY"
                  disabled={busy}
                  onChange={(e) =>
                    setYears((prev) => ({
                      ...prev,
                      [row.PersonID]: e.target.value.replace(/\D/g, "").slice(0, 4),
                    }))
                  }
                />
              </li>
            ))}
          </ul>
        )}
        {deathRows.length > 0 ? (
          <div className="directory-create__actions">
            <Button
              type="button"
              disabled={busy}
              onClick={() => void saveDeathYears()}
            >
              {messages.adminDeathYearsSave}
            </Button>
          </div>
        ) : null}
        {notice ? (
          <p className="directory-panel__hint">
            {messages.adminDeathYearsSave}: {notice}
          </p>
        ) : null}
      </section>
    </div>
  );
}
