"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { PersonCard, type PersonRow } from "@/components/people/people-panel";
import {
  PublisherCard,
  type PublisherRow,
} from "@/components/publishers/publishers-panel";
import {
  OPEN_PERSON_EVENT,
  OPEN_PUBLISHER_EVENT,
  type OpenPersonDetail,
  type OpenPublisherDetail,
} from "@/components/library/book-links";
import { personMessages } from "@/lib/i18n/generated/people-panel";
import { publisherMessages } from "@/lib/i18n/generated/publishers-panel";
import { useSheetZIndex } from "@/lib/use-sheet-z-index";

function pickPerson(
  people: PersonRow[],
  detail: OpenPersonDetail,
): PersonRow | null {
  if (detail.personID) {
    return people.find((person) => person.PersonID === detail.personID) ?? null;
  }
  const wanted = (detail.name ?? "").trim();
  if (!wanted) return null;
  return (
    people.find(
      (person) =>
        person.Name.trim() === wanted ||
        (person.NameFa ?? "").trim() === wanted ||
        (person.NameEn ?? "").trim() === wanted,
    ) ??
    people[0] ??
    null
  );
}

function pickPublisher(
  publishers: PublisherRow[],
  detail: OpenPublisherDetail,
): PublisherRow | null {
  if (detail.publisherID) {
    return (
      publishers.find((publisher) => publisher.PublisherID === detail.publisherID) ??
      null
    );
  }
  const wanted = (detail.name ?? "").trim();
  if (!wanted) return null;
  return (
    publishers.find(
      (publisher) =>
        publisher.Name.trim() === wanted ||
        (publisher.NameEn ?? "").trim() === wanted,
    ) ??
    publishers[0] ??
    null
  );
}

type OpenPerson = {
  key: string;
  person: PersonRow;
  isAdmin: boolean;
};

type OpenPublisher = {
  key: string;
  publisher: PublisherRow;
  isAdmin: boolean;
};

type PendingSheet = {
  key: string;
  title: string;
};

function RecordLoadingSheet({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) {
  const sheetZIndex = useSheetZIndex(true);
  if (typeof document === "undefined") return null;
  return createPortal(
    <article
      className="person-accordion is-open"
      style={sheetZIndex ? { zIndex: sheetZIndex } : undefined}
    >
      <button
        type="button"
        className="book-sheet__backdrop"
        aria-label={personMessages.personClose}
        onClick={onClose}
      />
      <button
        type="button"
        className="book-sheet__close person-accordion__close"
        aria-label={personMessages.personClose}
        onClick={onClose}
      >
        <X size={22} strokeWidth={2.4} />
      </button>
      <div className="person-accordion__summary">
        <div className="person-accordion__heading">
          <h3 className="directory-card__name">{title}</h3>
        </div>
        <p className="directory-card__status">{personMessages.bookDetailLoading}</p>
      </div>
    </article>,
    document.body,
  );
}

/** Opens person and publisher records above any sheet already on screen. */
export function GlobalEntitySheets() {
  const [people, setPeople] = useState<OpenPerson[]>([]);
  const [publishers, setPublishers] = useState<OpenPublisher[]>([]);
  const [pending, setPending] = useState<PendingSheet[]>([]);
  const closedPending = useRef(new Set<string>());

  useEffect(() => {
    function startPending(title: string): string {
      const key = `pending:${Date.now()}:${Math.random().toString(36).slice(2)}`;
      setPending((current) => [...current, { key, title }]);
      return key;
    }

    function finishPending(key: string) {
      setPending((current) => current.filter((item) => item.key !== key));
    }

    function wasClosed(key: string) {
      return closedPending.current.has(key);
    }

    async function onPerson(event: Event) {
      const detail = (event as CustomEvent<OpenPersonDetail>).detail;
      if (!detail) return;
      const title = (detail.name ?? "").trim() || personMessages.bookDetailLoading;
      const pendingKey = startPending(title);
      try {
        if (detail.personID) {
          const res = await fetch(
            `/api/people/${encodeURIComponent(detail.personID)}`,
          );
          const data = (await res.json()) as {
            person?: PersonRow;
            isAdmin?: boolean;
          };
          if (!wasClosed(pendingKey) && res.ok && data.person) {
            setPeople((current) => [
              ...current,
              {
                key: `${data.person!.PersonID}:${Date.now()}`,
                person: data.person!,
                isAdmin: data.isAdmin === true,
              },
            ]);
          }
          return;
        }
        const name = (detail.name ?? "").trim();
        if (!name) return;
        const params = new URLSearchParams({
          q: name,
          sort: "name",
          pageSize: "20",
        });
        const res = await fetch(`/api/people?${params.toString()}`);
        const data = (await res.json()) as {
          people?: PersonRow[];
        };
        const person = pickPerson(data.people ?? [], detail);
        if (!res.ok || !person) {
          if (!wasClosed(pendingKey)) {
            window.location.assign(
              `/people?q=${encodeURIComponent(name)}&edit=1`,
            );
          }
          return;
        }
        const detailRes = await fetch(
          `/api/people/${encodeURIComponent(person.PersonID)}`,
        );
        const detailData = (await detailRes.json()) as {
          person?: PersonRow;
          isAdmin?: boolean;
        };
        const loaded = detailData.person ?? person;
        if (!wasClosed(pendingKey)) {
          setPeople((current) => [
            ...current,
            {
              key: `${loaded.PersonID}:${Date.now()}`,
              person: loaded,
              isAdmin: detailData.isAdmin === true,
            },
          ]);
        }
      } catch {
        /* keep the current sheet if lookup fails */
      } finally {
        finishPending(pendingKey);
      }
    }

    async function onPublisher(event: Event) {
      const detail = (event as CustomEvent<OpenPublisherDetail>).detail;
      if (!detail) return;
      const title =
        (detail.name ?? "").trim() || publisherMessages.bookDetailLoading;
      const pendingKey = startPending(title);
      try {
        if (detail.publisherID) {
          const res = await fetch(
            `/api/publishers/${encodeURIComponent(detail.publisherID)}`,
          );
          const data = (await res.json()) as {
            publisher?: PublisherRow;
            isAdmin?: boolean;
          };
          if (!wasClosed(pendingKey) && res.ok && data.publisher) {
            setPublishers((current) => [
              ...current,
              {
                key: `${data.publisher!.PublisherID}:${Date.now()}`,
                publisher: data.publisher!,
                isAdmin: data.isAdmin === true,
              },
            ]);
          }
          return;
        }
        const name = (detail.name ?? "").trim();
        if (!name) return;
        const res = await fetch(
          `/api/publishers?q=${encodeURIComponent(name)}`,
        );
        const data = (await res.json()) as { publishers?: PublisherRow[] };
        const publisher = pickPublisher(data.publishers ?? [], detail);
        if (!res.ok || !publisher) {
          if (!wasClosed(pendingKey)) {
            window.location.assign(
              `/publishers?q=${encodeURIComponent(name)}&edit=1`,
            );
          }
          return;
        }
        const detailRes = await fetch(
          `/api/publishers/${encodeURIComponent(publisher.PublisherID)}`,
        );
        const detailData = (await detailRes.json()) as {
          publisher?: PublisherRow;
          isAdmin?: boolean;
        };
        const loaded = detailData.publisher ?? publisher;
        if (!wasClosed(pendingKey)) {
          setPublishers((current) => [
            ...current,
            {
              key: `${loaded.PublisherID}:${Date.now()}`,
              publisher: loaded,
              isAdmin: detailData.isAdmin === true,
            },
          ]);
        }
      } catch {
        /* keep the current sheet if lookup fails */
      } finally {
        finishPending(pendingKey);
      }
    }

    window.addEventListener(OPEN_PERSON_EVENT, onPerson);
    window.addEventListener(OPEN_PUBLISHER_EVENT, onPublisher);
    return () => {
      window.removeEventListener(OPEN_PERSON_EVENT, onPerson);
      window.removeEventListener(OPEN_PUBLISHER_EVENT, onPublisher);
    };
  }, []);

  return (
    <>
      {pending.map((entry) => (
        <RecordLoadingSheet
          key={entry.key}
          title={entry.title}
          onClose={() => {
            closedPending.current.add(entry.key);
            setPending((current) =>
              current.filter((item) => item.key !== entry.key),
            );
          }}
        />
      ))}
      {people.map((entry) => (
        <PersonCard
          key={entry.key}
          person={entry.person}
          messages={personMessages}
          isAdmin={entry.isAdmin}
          autoOpen
          onUpdated={() => undefined}
          onClosed={() =>
            setPeople((current) =>
              current.filter((item) => item.key !== entry.key),
            )
          }
        />
      ))}
      {publishers.map((entry) => (
        <PublisherCard
          key={entry.key}
          publisher={entry.publisher}
          messages={publisherMessages}
          isAdmin={entry.isAdmin}
          autoOpen
          onUpdated={() => undefined}
          onClosed={() =>
            setPublishers((current) =>
              current.filter((item) => item.key !== entry.key),
            )
          }
        />
      ))}
    </>
  );
}
