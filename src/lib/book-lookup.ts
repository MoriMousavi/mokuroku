/**
 * Free web metadata lookup (Open Library + Google Books).
 * Optional OpenAI vision for cover OCR when OPENAI_API_KEY is set.
 */

export type BookLookupSuggestion = {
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

function pickYear(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string") {
    const m = value.match(/(18|19|20)\d{2}/);
    return m?.[0] ?? "";
  }
  return "";
}

function asList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === "string" ? v : String(v ?? "")))
    .map((s) => s.trim())
    .filter(Boolean);
}

async function lookupOpenLibrary(
  query: string,
): Promise<BookLookupSuggestion[]> {
  const url = new URL("https://openlibrary.org/search.json");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "6");
  url.searchParams.set(
    "fields",
    "key,title,author_name,publisher,isbn,first_publish_year,language,cover_i",
  );

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    docs?: Array<Record<string, unknown>>;
  };

  return (data.docs ?? []).slice(0, 6).map((doc, index) => {
    const isbns = asList(doc.isbn);
    const coverId =
      typeof doc.cover_i === "number" ? doc.cover_i : Number(doc.cover_i);
    return {
      Title: String(doc.title ?? "").trim(),
      Author: asList(doc.author_name).slice(0, 3).join("، "),
      Publisher: asList(doc.publisher)[0] ?? "",
      Translator: "",
      ISBN: isbns.find((v) => v.replace(/\D/g, "").length >= 10) ?? isbns[0] ?? "",
      PublishYear: pickYear(doc.first_publish_year),
      Language: asList(doc.language)[0] ?? "",
      Description: "",
      CoverURL:
        Number.isFinite(coverId) && coverId > 0
          ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
          : "",
      Source: "openlibrary",
      Confidence: Math.max(0.45, 0.92 - index * 0.08),
    };
  });
}

async function lookupGoogleBooks(
  query: string,
): Promise<BookLookupSuggestion[]> {
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", query);
  url.searchParams.set("maxResults", "6");
  url.searchParams.set("printType", "books");
  const key = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (key) url.searchParams.set("key", key);

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    items?: Array<{
      volumeInfo?: Record<string, unknown>;
    }>;
  };

  return (data.items ?? []).slice(0, 6).map((item, index) => {
    const info = item.volumeInfo ?? {};
    const industry = Array.isArray(info.industryIdentifiers)
      ? (info.industryIdentifiers as Array<{ type?: string; identifier?: string }>)
      : [];
    const isbn13 = industry.find((x) => x.type === "ISBN_13")?.identifier;
    const isbn10 = industry.find((x) => x.type === "ISBN_10")?.identifier;
    const imageLinks =
      info.imageLinks && typeof info.imageLinks === "object"
        ? (info.imageLinks as Record<string, string>)
        : {};
    return {
      Title: String(info.title ?? "").trim(),
      Author: asList(info.authors).slice(0, 3).join("، "),
      Publisher: String(info.publisher ?? "").trim(),
      Translator: "",
      ISBN: isbn13 ?? isbn10 ?? "",
      PublishYear: pickYear(info.publishedDate),
      Language: String(info.language ?? "").trim(),
      Description: String(info.description ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 1200),
      CoverURL: imageLinks.thumbnail ?? imageLinks.smallThumbnail ?? "",
      Source: "google_books",
      Confidence: Math.max(0.4, 0.88 - index * 0.08),
    };
  });
}

function dedupeSuggestions(
  items: BookLookupSuggestion[],
): BookLookupSuggestion[] {
  const seen = new Set<string>();
  const out: BookLookupSuggestion[] = [];
  for (const item of items) {
    if (!item.Title) continue;
    const key = `${item.Title}|${item.Author}|${item.ISBN}`
      .toLocaleLowerCase("fa")
      .replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.sort((a, b) => b.Confidence - a.Confidence).slice(0, 8);
}

export async function lookupBookMetadata(
  query: string,
): Promise<BookLookupSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const settled = await Promise.allSettled([
    lookupOpenLibrary(q),
    lookupGoogleBooks(q),
  ]);

  const merged: BookLookupSuggestion[] = [];
  for (const result of settled) {
    if (result.status === "fulfilled") merged.push(...result.value);
  }
  return dedupeSuggestions(merged);
}

export type CoverVisionResult = {
  ok: boolean;
  suggestion?: BookLookupSuggestion;
  error?: string;
};

export async function suggestFromCoverImage(
  imageBase64: string,
  mimeType: string,
): Promise<CoverVisionResult> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: "vision_unavailable" };
  }

  const dataUrl = `data:${mimeType};base64,${imageBase64}`;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_VISION_MODEL?.trim() || "gpt-4o-mini",
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Extract bibliographic fields from a book cover photo. Return JSON with keys: Title, Author, Publisher, Translator, ISBN, PublishYear, Language, Description. Use empty string when unknown. Prefer Persian script when the cover is Persian.",
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Read this book cover and extract metadata.",
              },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!res.ok) {
      return { ok: false, error: "vision_failed" };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const suggestion: BookLookupSuggestion = {
      Title: String(parsed.Title ?? "").trim(),
      Author: String(parsed.Author ?? "").trim(),
      Publisher: String(parsed.Publisher ?? "").trim(),
      Translator: String(parsed.Translator ?? "").trim(),
      ISBN: String(parsed.ISBN ?? "").trim(),
      PublishYear: pickYear(parsed.PublishYear),
      Language: String(parsed.Language ?? "fa").trim() || "fa",
      Description: String(parsed.Description ?? "").trim(),
      CoverURL: "",
      Source: "cover_vision",
      Confidence: 0.8,
    };
    if (!suggestion.Title) return { ok: false, error: "vision_empty" };
    return { ok: true, suggestion };
  } catch {
    return { ok: false, error: "vision_failed" };
  }
}
