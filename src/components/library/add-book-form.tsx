"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BOOK_WORK_KINDS } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";
import { workKindLabel } from "@/lib/work-kind-labels";
import { cn } from "@/lib/utils";

type LibraryOption = {
  LibraryID: string;
  Name: string;
  IsDefault: boolean;
};

type SchemeOption = {
  ShelfSchemeID: string;
  Name: string;
  IsDefault: boolean;
};

type ShelfOption = { ShelfID: string; Name: string };

type Suggestion = {
  Title: string;
  Author: string;
  Publisher: string;
  Translator: string;
  ISBN: string;
  PublishYear: string;
  Language: string;
  Description: string;
  CoverURL: string;
  Source: string;
  Confidence: number;
};

type SimilarItem = {
  BookID: string;
  Title: string;
  Author: string;
  Publisher: string;
  ISBN: string;
  EditionNote: string;
  PublishYear: string;
  ReadingStatus: string;
};

type FormState = {
  title: string;
  titleEn: string;
  titleOriginal: string;
  author: string;
  publisher: string;
  translator: string;
  isbn: string;
  publishYear: string;
  language: string;
  editionNote: string;
  description: string;
  workKind: string;
  charactersEnabled: boolean;
  characters: string;
  plotSummary: string;
  readerTakeaways: string;
  readingStatus: "unread" | "reading" | "read";
  addToQueue: boolean;
  addToPurchaseQueue: boolean;
  coverPath: string;
  enrichmentSource: string;
};

type LibPlacement = {
  schemeID: string;
  shelfID: string;
  schemes: SchemeOption[];
  shelves: ShelfOption[];
  loading: boolean;
};

function libraryReturnHref(library: LibraryOption | undefined) {
  if (!library || library.IsDefault) return "/";
  return `/libraries/${library.LibraryID}`;
}

export function AddBookForm({
  libraries,
  initialLibraryID,
  initialSchemeID,
  initialShelfID,
  initialSchemes,
  initialShelves,
  messages,
}: {
  libraries: LibraryOption[];
  initialLibraryID: string;
  initialSchemeID?: string;
  initialShelfID?: string;
  initialSchemes: SchemeOption[];
  initialShelves: ShelfOption[];
  messages: Messages;
}) {
  const router = useRouter();
  const libraryID = initialLibraryID;
  const [placements, setPlacements] = useState<Record<string, LibPlacement>>(
    () => {
      const homeScheme =
        initialSchemeID ??
        initialSchemes.find((s) => s.IsDefault)?.ShelfSchemeID ??
        initialSchemes[0]?.ShelfSchemeID ??
        "";
      const map: Record<string, LibPlacement> = {};
      for (const lib of libraries) {
        if (lib.LibraryID === initialLibraryID) {
          map[lib.LibraryID] = {
            schemeID: homeScheme,
            shelfID: initialShelfID ?? "",
            schemes: initialSchemes,
            shelves: initialShelves,
            loading: false,
          };
        } else {
          map[lib.LibraryID] = {
            schemeID: "",
            shelfID: "",
            schemes: [],
            shelves: [],
            loading: false,
          };
        }
      }
      return map;
    },
  );
  const [form, setForm] = useState<FormState>({
    title: "",
    titleEn: "",
    titleOriginal: "",
    author: "",
    publisher: "",
    translator: "",
    isbn: "",
    publishYear: "",
    language: "fa",
    editionNote: "",
    description: "",
    workKind: "other",
    charactersEnabled: false,
    characters: "",
    plotSummary: "",
    readerTakeaways: "",
    readingStatus: "unread",
    addToQueue: false,
    addToPurchaseQueue: false,
    coverPath: "",
    enrichmentSource: "",
  });
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [similar, setSimilar] = useState<SimilarItem[]>([]);
  const [ackSimilar, setAckSimilar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const selectedLibrary = libraries.find((l) => l.LibraryID === libraryID);
  const returnHref = libraryReturnHref(selectedLibrary);

  function patch(partial: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...partial }));
    setAckSimilar(false);
  }

  function patchPlacement(
    libID: string,
    partial: Partial<LibPlacement>,
  ) {
    setPlacements((prev) => ({
      ...prev,
      [libID]: { ...(prev[libID] ?? {
        schemeID: "",
        shelfID: "",
        schemes: [],
        shelves: [],
        loading: false,
      }), ...partial },
    }));
  }

  async function ensureSchemesLoaded(libID: string) {
    const row = placements[libID];
    if (row && row.schemes.length > 0) return row;
    patchPlacement(libID, { loading: true });
    try {
      const res = await fetch(`/api/libraries/${libID}/schemes`);
      const data = (await res.json()) as { schemes?: SchemeOption[] };
      const list = res.ok ? (data.schemes ?? []) : [];
      patchPlacement(libID, { schemes: list, loading: false });
      return {
        schemeID: row?.schemeID ?? "",
        shelfID: row?.shelfID ?? "",
        schemes: list,
        shelves: row?.shelves ?? [],
        loading: false,
      } satisfies LibPlacement;
    } catch {
      patchPlacement(libID, { loading: false });
      return row;
    }
  }

  async function onPlacementSchemeChange(libID: string, nextSchemeID: string) {
    if (!nextSchemeID) {
      patchPlacement(libID, { schemeID: "", shelfID: "", shelves: [] });
      return;
    }
    patchPlacement(libID, { schemeID: nextSchemeID, shelfID: "", loading: true });
    try {
      const res = await fetch(`/api/schemes/${nextSchemeID}/shelves`);
      const data = (await res.json()) as { shelves?: ShelfOption[] };
      const nextShelves = res.ok ? (data.shelves ?? []) : [];
      patchPlacement(libID, {
        schemeID: nextSchemeID,
        shelves: nextShelves,
        shelfID: "",
        loading: false,
      });
    } catch {
      patchPlacement(libID, { loading: false });
    }
  }

  useEffect(() => {
    for (const lib of libraries) {
      if (lib.LibraryID === initialLibraryID) continue;
      void ensureSchemesLoaded(lib.LibraryID);
    }
    // Load scheme lists for other libraries once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const title = form.title.trim();
    const isbn = form.isbn.trim();
    const author = form.author.trim();
    const timer = window.setTimeout(() => {
      if (title.length < 2 && isbn.length < 10) {
        setSimilar([]);
        return;
      }
      const params = new URLSearchParams({
        libraryId: libraryID,
        title,
      });
      if (author) params.set("author", author);
      if (isbn) params.set("isbn", isbn);
      void fetch(`/api/books/similar?${params}`)
        .then(async (res) => {
          const data = (await res.json()) as { items?: SimilarItem[] };
          if (res.ok) setSimilar(data.items ?? []);
        })
        .catch(() => setSimilar([]));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [form.title, form.author, form.isbn, libraryID]);

  const blockedBySimilar = similar.length > 0 && !ackSimilar;

  const coverPreview = useMemo(() => {
    if (form.coverPath) return `/api/covers/${form.coverPath}`;
    return null;
  }, [form.coverPath]);

  async function runLookup() {
    setError(null);
    setHint(null);
    const q = form.title.trim() || form.isbn.trim() || form.author.trim();
    if (q.length < 2) {
      setError(messages.bookTitleRequired);
      return;
    }
    setLookingUp(true);
    try {
      const res = await fetch(`/api/books/lookup?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as {
        suggestions?: Suggestion[];
        error?: string;
      };
      if (!res.ok) {
        setError(messages.bookLookupError);
        return;
      }
      const list = data.suggestions ?? [];
      setSuggestions(list);
      if (list.length === 0) setHint(messages.bookLookupEmpty);
    } catch {
      setError(messages.bookLookupError);
    } finally {
      setLookingUp(false);
    }
  }

  function applySuggestion(item: Suggestion) {
    setForm((prev) => ({
      ...prev,
      title: item.Title || prev.title,
      author: item.Author || prev.author,
      publisher: item.Publisher || prev.publisher,
      translator: item.Translator || prev.translator,
      isbn: item.ISBN || prev.isbn,
      publishYear: item.PublishYear || prev.publishYear,
      language: item.Language || prev.language || "fa",
      description: item.Description || prev.description,
      enrichmentSource: item.Source,
    }));
    setHint(messages.bookEnrichedHint);
    setAckSimilar(false);
  }

  async function onCoverSelected(file: File | null) {
    if (!file) return;
    setError(null);
    setHint(null);
    setDetecting(true);
    try {
      const body = new FormData();
      body.set("cover", file);
      const res = await fetch("/api/books/lookup/cover", {
        method: "POST",
        body,
      });
      const data = (await res.json()) as {
        coverPath?: string;
        vision?: boolean;
        suggestion?: Suggestion;
        suggestions?: Suggestion[];
        error?: string;
      };
      if (!res.ok || !data.coverPath) {
        setError(messages.bookSaveError);
        return;
      }
      setForm((prev) => ({ ...prev, coverPath: data.coverPath! }));
      if (data.vision && data.suggestion) {
        applySuggestion(data.suggestion);
        setSuggestions(data.suggestions ?? [data.suggestion]);
        setHint(messages.bookEnrichedHint);
      } else {
        setHint(messages.bookCoverVisionOff);
      }
    } catch {
      setError(messages.bookLookupError);
    } finally {
      setDetecting(false);
    }
  }

  async function save() {
    setError(null);
    if (!form.title.trim()) {
      setError(messages.bookTitleRequired);
      return;
    }
    if (blockedBySimilar) return;
    setBusy(true);
    try {
      const res = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          libraryID,
          title: form.title,
          titleFa: form.title,
          titleEn: form.titleEn,
          titleOriginal: form.titleOriginal,
          author: form.author,
          publisher: form.publisher,
          translator: form.translator,
          isbn: form.isbn,
          publishYear: form.publishYear,
          language: form.language,
          editionNote: form.editionNote,
          description: form.description,
          workKind: form.workKind,
          characters: form.charactersEnabled ? form.characters : "",
          plotSummary: form.plotSummary,
          readerTakeaways: form.readerTakeaways,
          coverPath: form.coverPath || null,
          enrichmentSource: form.enrichmentSource,
          shelfID: placements[libraryID]?.shelfID || null,
          placements: libraries.map((lib) => {
            const row = placements[lib.LibraryID];
            const shelf =
              row?.shelfID ||
              (row?.schemeID && row.shelves[0]?.ShelfID) ||
              null;
            return {
              libraryID: lib.LibraryID,
              shelfID: shelf,
            };
          }),
          readingStatus: form.readingStatus,
          addToQueue: form.addToQueue,
          addToPurchaseQueue: form.addToPurchaseQueue,
        }),
      });
      if (!res.ok) {
        setError(messages.bookSaveError);
        return;
      }
      router.push(returnHref);
      router.refresh();
    } catch {
      setError(messages.bookSaveError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="add-book">
      <section className="add-book__panel">
        <div className="add-book__toolbar">
          <Button
            type="button"
            variant="outline"
            disabled={lookingUp || busy}
            onClick={() => void runLookup()}
          >
            {lookingUp ? messages.bookLookingUp : messages.bookLookup}
          </Button>
          <label className="add-book__cover-btn">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              disabled={detecting || busy}
              onChange={(e) =>
                void onCoverSelected(e.target.files?.[0] ?? null)
              }
            />
            <span>
              {detecting ? messages.bookCoverDetecting : messages.bookCoverDetect}
            </span>
          </label>
        </div>

        {hint ? <p className="add-book__hint">{hint}</p> : null}

        {coverPreview ? (
          <div className="add-book__cover-preview">
            {/* eslint-disable-next-line @next/next/no-img-element -- local authenticated cover file */}
            <img src={coverPreview} alt="" />
            <span>{messages.bookCoverSaved}</span>
          </div>
        ) : null}

        {suggestions.length > 0 ? (
          <div className="add-book__suggestions">
            {suggestions.map((item, index) => (
              <button
                key={`${item.Source}-${item.Title}-${index}`}
                type="button"
                className="add-book__suggestion"
                onClick={() => applySuggestion(item)}
              >
                <span className="add-book__suggestion-title">{item.Title}</span>
                <span className="add-book__suggestion-meta">
                  {[item.Author, item.Publisher, item.PublishYear]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className="add-book__suggestion-source">
                  {messages.bookLookupSource}: {item.Source}
                </span>
                <span className="add-book__suggestion-apply">
                  {messages.bookLookupApply}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {similar.length > 0 ? (
          <div className="add-book__similar" role="status">
            <p className="add-book__similar-title">{messages.bookSimilarTitle}</p>
            <p className="add-book__similar-hint">{messages.bookSimilarHint}</p>
            <ul className="add-book__similar-list">
              {similar.map((item) => (
                <li key={item.BookID}>
                  <strong>{item.Title}</strong>
                  <span>
                    {[item.Author, item.Publisher, item.EditionNote, item.ISBN]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAckSimilar(true)}
            >
              {messages.bookSimilarContinue}
            </Button>
          </div>
        ) : null}

        <div className="add-book__grid">
          <div className="add-book__field">
            <Label htmlFor="book-title-fa">{messages.bookTitleFa}</Label>
            <Input
              id="book-title-fa"
              value={form.title}
              maxLength={300}
              onChange={(e) => patch({ title: e.target.value })}
              autoFocus
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-title-en">{messages.bookTitleEn}</Label>
            <Input
              id="book-title-en"
              value={form.titleEn}
              maxLength={300}
              onChange={(e) => patch({ titleEn: e.target.value })}
              dir="ltr"
            />
          </div>
          <div className="add-book__field add-book__field--wide">
            <Label htmlFor="book-title-original">
              {messages.bookTitleOriginal}
            </Label>
            <Input
              id="book-title-original"
              value={form.titleOriginal}
              maxLength={300}
              onChange={(e) => patch({ titleOriginal: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-author">{messages.bookAuthor}</Label>
            <Input
              id="book-author"
              value={form.author}
              maxLength={300}
              onChange={(e) => patch({ author: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-publisher">{messages.bookPublisher}</Label>
            <Input
              id="book-publisher"
              value={form.publisher}
              maxLength={300}
              onChange={(e) => patch({ publisher: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-translator">{messages.bookTranslator}</Label>
            <Input
              id="book-translator"
              value={form.translator}
              maxLength={300}
              onChange={(e) => patch({ translator: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-isbn">{messages.bookIsbn}</Label>
            <Input
              id="book-isbn"
              value={form.isbn}
              maxLength={32}
              onChange={(e) => patch({ isbn: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-year">{messages.bookYear}</Label>
            <Input
              id="book-year"
              value={form.publishYear}
              maxLength={12}
              onChange={(e) => patch({ publishYear: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-language">{messages.bookLanguage}</Label>
            <Input
              id="book-language"
              value={form.language}
              maxLength={16}
              onChange={(e) => patch({ language: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-edition">{messages.bookEdition}</Label>
            <Input
              id="book-edition"
              value={form.editionNote}
              maxLength={300}
              onChange={(e) => patch({ editionNote: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-work-kind">{messages.bookWorkKind}</Label>
            <select
              id="book-work-kind"
              className="scheme-select"
              value={form.workKind}
              onChange={(e) => patch({ workKind: e.target.value })}
            >
              {BOOK_WORK_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {workKindLabel(kind, messages)}
                </option>
              ))}
            </select>
          </div>
          <div className="add-book__field add-book__field--wide">
            <label className="add-book__check">
              <input
                type="checkbox"
                checked={form.charactersEnabled}
                onChange={(e) =>
                  patch({
                    charactersEnabled: e.target.checked,
                    characters: e.target.checked ? form.characters : "",
                  })
                }
              />
              {messages.bookCharactersEnable}
            </label>
            {form.charactersEnabled ? (
              <>
                <Label htmlFor="book-characters">{messages.bookCharacters}</Label>
                <textarea
                  id="book-characters"
                  className="add-book__textarea"
                  rows={2}
                  placeholder={messages.bookCharactersHint}
                  value={form.characters}
                  maxLength={8000}
                  onChange={(e) => patch({ characters: e.target.value })}
                />
              </>
            ) : null}
          </div>
          <div className="add-book__field add-book__field--wide">
            <Label htmlFor="book-plot">{messages.bookPlotSummary}</Label>
            <textarea
              id="book-plot"
              className="add-book__textarea"
              rows={3}
              value={form.plotSummary}
              maxLength={8000}
              onChange={(e) => patch({ plotSummary: e.target.value })}
            />
          </div>
          <div className="add-book__field add-book__field--wide">
            <Label htmlFor="book-takeaways">
              {messages.bookReaderTakeaways}
            </Label>
            <textarea
              id="book-takeaways"
              className="add-book__textarea"
              rows={3}
              value={form.readerTakeaways}
              maxLength={8000}
              onChange={(e) => patch({ readerTakeaways: e.target.value })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="book-status">{messages.bookReadingStatus}</Label>
            <select
              id="book-status"
              className="scheme-select"
              value={form.readingStatus}
              onChange={(e) =>
                patch({
                  readingStatus: e.target.value as FormState["readingStatus"],
                })
              }
            >
              <option value="unread">{messages.readingStatusUnread}</option>
              <option value="reading">{messages.readingStatusReading}</option>
              <option value="read">{messages.readingStatusRead}</option>
            </select>
          </div>
          <div className="add-book__field add-book__field--wide">
            <Label htmlFor="book-description">{messages.bookDescription}</Label>
            <textarea
              id="book-description"
              className="add-book__textarea"
              rows={4}
              value={form.description}
              maxLength={4000}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </div>
        </div>

        <div className="add-book__placement">
          <p className="add-book__placement-title">{messages.bookPlacementTitle}</p>
          <p className="add-book__placement-hint">{messages.bookPlacementHint}</p>

          <ul className="add-book__lib-list">
            {libraries.map((lib) => {
              const row = placements[lib.LibraryID];
              const schemes = row?.schemes ?? [];
              const shelves = row?.shelves ?? [];
              const loading = row?.loading ?? false;
              return (
                <li key={lib.LibraryID} className="add-book__lib-row">
                  <p className="add-book__lib-name">
                    {lib.Name}
                    {lib.IsDefault ? ` (${messages.defaultBadge})` : ""}
                    {lib.LibraryID === libraryID
                      ? ` · ${messages.bookLibrary}`
                      : ""}
                  </p>
                  <div className="add-book__grid">
                    <div className="add-book__field">
                      <Label htmlFor={`scheme-${lib.LibraryID}`}>
                        {messages.bookScheme}
                      </Label>
                      <select
                        id={`scheme-${lib.LibraryID}`}
                        className="scheme-select"
                        value={row?.schemeID ?? ""}
                        disabled={busy || loading}
                        onFocus={() => void ensureSchemesLoaded(lib.LibraryID)}
                        onChange={(e) =>
                          void onPlacementSchemeChange(
                            lib.LibraryID,
                            e.target.value,
                          )
                        }
                      >
                        <option value="">
                          {messages.bookPlacementDefault}
                        </option>
                        {schemes.map((scheme) => (
                          <option
                            key={scheme.ShelfSchemeID}
                            value={scheme.ShelfSchemeID}
                          >
                            {scheme.Name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="add-book__field">
                      <Label htmlFor={`shelf-${lib.LibraryID}`}>
                        {messages.bookShelf}
                      </Label>
                      <select
                        id={`shelf-${lib.LibraryID}`}
                        className="scheme-select"
                        value={row?.shelfID ?? ""}
                        disabled={busy || loading || !row?.schemeID}
                        onChange={(e) =>
                          patchPlacement(lib.LibraryID, {
                            shelfID: e.target.value,
                          })
                        }
                      >
                        <option value="">
                          {messages.bookPlacementDefault}
                        </option>
                        {shelves.map((shelf) => (
                          <option key={shelf.ShelfID} value={shelf.ShelfID}>
                            {shelf.Name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <label className="add-book__check">
          <input
            type="checkbox"
            checked={form.addToQueue}
            onChange={(e) => patch({ addToQueue: e.target.checked })}
          />
          {messages.bookAddToQueue}
        </label>
        <label className="add-book__check">
          <input
            type="checkbox"
            checked={form.addToPurchaseQueue}
            onChange={(e) =>
              patch({ addToPurchaseQueue: e.target.checked })
            }
          />
          {messages.bookAddToPurchaseQueue}
        </label>
        <p className="add-book__queue-hint">{messages.bookQueueNoShelfHint}</p>

        {error ? (
          <p className="scheme-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="add-book__actions">
          <Button
            type="button"
            disabled={busy || blockedBySimilar}
            className={cn(blockedBySimilar && "is-blocked")}
            onClick={() => void save()}
          >
            {busy ? messages.bookSaving : messages.bookSave}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => router.push(returnHref)}
          >
            {messages.cancel}
          </Button>
        </div>
      </section>
    </div>
  );
}
