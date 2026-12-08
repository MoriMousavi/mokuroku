"use client";

import { useEffect, useMemo, useState } from "react";
import { Label } from "@/components/ui/label";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import type { Messages } from "@/lib/i18n";

export type SubjectCategoryOption = {
  CategoryID: string;
  Title: string;
  Description?: string;
  ParentCategoryID?: string | null;
  IsActive: boolean;
  children?: SubjectCategoryOption[];
  Children?: SubjectCategoryOption[];
};

export function useSubjectCategoryTree(activeOnly = true) {
  const [tree, setTree] = useState<SubjectCategoryOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetch(`/api/categories?tree=1&activeOnly=${activeOnly ? "1" : "0"}`)
      .then((r) => r.json())
      .then((d: { categories?: SubjectCategoryOption[] }) => {
        if (!cancelled) setTree(d.categories ?? []);
      })
      .catch(() => {
        if (!cancelled) setTree([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeOnly]);

  return { tree, loading };
}

export function SubjectCategoryFields({
  messages,
  disabled,
  mainCategoryID,
  subCategoryID,
  onChange,
  /** Include inactive options (edit mode so existing values remain visible). */
  includeInactive = false,
}: {
  messages: Messages;
  disabled?: boolean;
  mainCategoryID: string;
  subCategoryID: string;
  onChange: (next: {
    mainCategoryID: string;
    subCategoryID: string;
  }) => void;
  includeInactive?: boolean;
}) {
  const { tree, loading } = useSubjectCategoryTree(!includeInactive);

  const mainOptions: SearchableSelectOption[] = useMemo(
    () =>
      tree.map((c) => ({
        value: c.CategoryID,
        label: c.Title,
        meta: c.IsActive ? undefined : messages.categoryInactive,
      })),
    [tree, messages.categoryInactive],
  );

  const selectedMain = tree.find((c) => c.CategoryID === mainCategoryID);
  const subList =
    selectedMain?.children ?? selectedMain?.Children ?? [];

  const subOptions: SearchableSelectOption[] = useMemo(
    () =>
      subList.map((c) => ({
        value: c.CategoryID,
        label: c.Title,
        meta: c.IsActive ? undefined : messages.categoryInactive,
      })),
    [subList, messages.categoryInactive],
  );

  function setMain(nextMain: string) {
    if (!nextMain) {
      onChange({ mainCategoryID: "", subCategoryID: "" });
      return;
    }
    const main = tree.find((c) => c.CategoryID === nextMain);
    const kids = main?.children ?? main?.Children ?? [];
    const keepSub =
      subCategoryID && kids.some((c) => c.CategoryID === subCategoryID)
        ? subCategoryID
        : "";
    onChange({ mainCategoryID: nextMain, subCategoryID: keepSub });
  }

  return (
    <div className="add-book__grid">
      <div className="add-book__field">
        <Label htmlFor="book-main-category">
          {messages.bookPrimaryCategory}
        </Label>
        <SearchableSelect
          id="book-main-category"
          value={mainCategoryID}
          options={mainOptions}
          disabled={disabled || loading}
          placeholder={messages.categoryMainPlaceholder}
          searchPlaceholder={messages.categorySearchPlaceholder}
          emptyLabel={messages.categoryEmpty}
          onChange={setMain}
        />
      </div>
      <div className="add-book__field">
        <Label htmlFor="book-sub-category">{messages.bookTopics}</Label>
        <SearchableSelect
          id="book-sub-category"
          value={subCategoryID}
          options={subOptions}
          disabled={disabled || loading || !mainCategoryID}
          placeholder={
            mainCategoryID
              ? messages.categorySubPlaceholder
              : messages.categorySubNeedsMain
          }
          searchPlaceholder={messages.categorySearchPlaceholder}
          emptyLabel={messages.categoryEmpty}
          onChange={(sub) =>
            onChange({ mainCategoryID, subCategoryID: sub })
          }
        />
      </div>
    </div>
  );
}

export function formatSubjectLabel(
  mainTitle: string,
  subTitle: string,
): string {
  const main = mainTitle.trim();
  const sub = subTitle.trim();
  if (main && sub) return `${main} / ${sub}`;
  return main || sub || "";
}
