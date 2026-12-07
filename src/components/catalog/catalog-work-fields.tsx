"use client";

import { Input } from "@/components/ui/input";
import {
  formatCatalogWork,
  type CatalogWork,
} from "@/lib/catalogs/catalog-works";
import type { Messages } from "@/lib/i18n";

const emptyWork = (): CatalogWork => ({
  Title: "",
  Publisher: "",
  Translator: "",
});

export function CatalogWorkEditor({
  works,
  disabled,
  messages,
  onChange,
}: {
  works: CatalogWork[];
  disabled?: boolean;
  messages: Messages;
  onChange: (works: CatalogWork[]) => void;
}) {
  function patch(index: number, partial: Partial<CatalogWork>) {
    onChange(
      works.map((work, i) => (i === index ? { ...work, ...partial } : work)),
    );
  }

  return (
    <div className="catalog-works">
      {works.map((work, index) => (
        <div className="catalog-works__row" key={index}>
          <Input
            value={work.Title}
            maxLength={300}
            disabled={disabled}
            placeholder={messages.workTitle}
            aria-label={messages.workTitle}
            onChange={(e) => patch(index, { Title: e.target.value })}
          />
          <Input
            value={work.Publisher}
            maxLength={300}
            disabled={disabled}
            placeholder={messages.workPublisher}
            aria-label={messages.workPublisher}
            onChange={(e) => patch(index, { Publisher: e.target.value })}
          />
          <Input
            value={work.Translator}
            maxLength={300}
            disabled={disabled}
            placeholder={messages.workTranslator}
            aria-label={messages.workTranslator}
            onChange={(e) => patch(index, { Translator: e.target.value })}
          />
          <button
            type="button"
            className="directory-card__text-btn"
            disabled={disabled}
            onClick={() => onChange(works.filter((_, i) => i !== index))}
          >
            {messages.workRemove}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="directory-card__text-btn"
        disabled={disabled}
        onClick={() => onChange([...works, emptyWork()])}
      >
        {messages.workAdd}
      </button>
    </div>
  );
}

export function CatalogWorkList({
  works,
  empty,
}: {
  works: CatalogWork[];
  empty: string;
}) {
  if (works.length === 0) {
    if (!empty) return null;
    return <p className="directory-card__status">{empty}</p>;
  }
  return (
    <ul className="catalog-works__list">
      {works.map((work, index) => (
        <li key={`${work.Title}-${index}`}>{formatCatalogWork(work)}</li>
      ))}
    </ul>
  );
}
