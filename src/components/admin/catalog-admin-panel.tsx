"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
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

export function CatalogAdminPanel({ messages }: { messages: Messages }) {
  const [items, setItems] = useState<ChangeRow[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/catalog-changes");
    const data = (await res.json()) as { items?: ChangeRow[] };
    if (res.ok) setItems(data.items ?? []);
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
    </div>
  );
}
