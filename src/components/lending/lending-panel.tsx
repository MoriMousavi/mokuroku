"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { EntityThumb } from "@/components/ui/entity-thumb";
import type { Messages } from "@/lib/i18n";

export type LendingView = {
  LendingRequestID: string;
  Status: string;
  Message: string;
  OwnerNote: string;
  RequestedAt: string;
  BookID: string;
  Title: string;
  Author: string;
  CoverPath: string | null;
  CoverColor?: string | null;
  LibraryName: string;
  OwnerDisplayName: string;
  BorrowerDisplayName: string;
};

function statusLabel(status: string, messages: Messages) {
  if (status === "approved") return messages.lendingStatusApproved;
  if (status === "rejected") return messages.lendingStatusRejected;
  if (status === "returned") return messages.lendingStatusReturned;
  if (status === "cancelled") return messages.lendingStatusCancelled;
  return messages.lendingStatusRequested;
}

function isQueueStatus(status: string) {
  return (
    status === "requested" ||
    status === "rejected" ||
    status === "cancelled"
  );
}

function isConfirmedStatus(status: string) {
  return status === "approved" || status === "returned";
}

function sortByRequestedAtDesc(a: LendingView, b: LendingView) {
  return b.RequestedAt.localeCompare(a.RequestedAt);
}

export function LendingPanel({
  direction,
  messages,
}: {
  direction: "in" | "out";
  messages: Messages;
}) {
  const [requests, setRequests] = useState<LendingView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/lending?dir=${direction}`);
    const data = (await res.json()) as { requests?: LendingView[] };
    if (res.ok) setRequests(data.requests ?? []);
    setLoading(false);
  }, [direction]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(
    requestID: string,
    decision: "approved" | "rejected" | "returned" | "cancelled",
  ) {
    setBusyId(requestID);
    setError(null);
    try {
      const res = await fetch(`/api/lending/${requestID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) {
        setError(messages.lendingActionError);
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  const queue = useMemo(
    () => requests.filter((r) => isQueueStatus(r.Status)).sort(sortByRequestedAtDesc),
    [requests],
  );
  const confirmed = useMemo(
    () =>
      requests
        .filter((r) => isConfirmedStatus(r.Status))
        .sort(sortByRequestedAtDesc),
    [requests],
  );

  const confirmedTitle =
    direction === "out"
      ? messages.lendingSectionOutConfirmed
      : messages.lendingSectionInConfirmed;

  if (loading) {
    return <p className="book-sheet__status">{messages.bookDetailLoading}</p>;
  }

  function renderCard(req: LendingView) {
    return (
      <li key={req.LendingRequestID} className="lending-card">
        <div className="lending-card__head">
          <EntityThumb
            kind="book"
            name={req.Title}
            path={req.CoverPath}
            coverColor={req.CoverColor}
            size="md"
          />
          <div className="lending-card__head-text">
            <p className="lending-card__title">{req.Title}</p>
            {req.Author ? (
              <p className="lending-card__meta">{req.Author}</p>
            ) : null}
          </div>
        </div>
        <p className="lending-card__meta">{req.LibraryName}</p>
        <p className="lending-card__status">
          {statusLabel(req.Status, messages)}
        </p>
        {direction === "out" ? (
          <p className="lending-card__meta">
            {messages.lendingBorrower}: {req.BorrowerDisplayName}
          </p>
        ) : (
          <p className="lending-card__meta">
            {messages.lendingOwner}: {req.OwnerDisplayName}
          </p>
        )}
        {req.Message.trim() ? (
          <p className="lending-card__message">{req.Message}</p>
        ) : null}
        <p className="lending-card__date">
          {messages.lendingRequestedAt}:{" "}
          <time dateTime={req.RequestedAt}>{req.RequestedAt}</time>
        </p>
        <div className="lending-card__actions">
          {direction === "out" && req.Status === "requested" ? (
            <>
              <Button
                type="button"
                size="sm"
                disabled={busyId === req.LendingRequestID}
                onClick={() => void decide(req.LendingRequestID, "approved")}
              >
                {messages.lendingApprove}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busyId === req.LendingRequestID}
                onClick={() => void decide(req.LendingRequestID, "rejected")}
              >
                {messages.lendingReject}
              </Button>
            </>
          ) : null}
          {direction === "out" && req.Status === "approved" ? (
            <Button
              type="button"
              size="sm"
              disabled={busyId === req.LendingRequestID}
              onClick={() => void decide(req.LendingRequestID, "returned")}
            >
              {messages.lendingReturn}
            </Button>
          ) : null}
          {direction === "in" &&
          (req.Status === "requested" || req.Status === "approved") ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busyId === req.LendingRequestID}
              onClick={() => void decide(req.LendingRequestID, "cancelled")}
            >
              {messages.lendingCancel}
            </Button>
          ) : null}
        </div>
      </li>
    );
  }

  function renderSection(
    title: string,
    items: LendingView[],
    emptyLabel: string,
  ) {
    return (
      <section className="lending-section">
        <header className="lending-section__header">
          <h2 className="lending-section__title">{title}</h2>
          <span className="lending-section__count">{items.length}</span>
        </header>
        {items.length === 0 ? (
          <p className="explore-empty lending-section__empty">{emptyLabel}</p>
        ) : (
          <ul className="lending-cards">{items.map(renderCard)}</ul>
        )}
      </section>
    );
  }

  return (
    <div className="tool-panel lending-panel">
      {error ? <p className="scheme-error">{error}</p> : null}
      <div className="lending-panel__toolbar">
        <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
          {messages.lendingReload}
        </Button>
      </div>
      {renderSection(
        messages.lendingSectionQueue,
        queue,
        messages.lendingQueueEmpty,
      )}
      {renderSection(confirmedTitle, confirmed, messages.lendingConfirmedEmpty)}
    </div>
  );
}
