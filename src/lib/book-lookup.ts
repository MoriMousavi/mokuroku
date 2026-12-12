/**
 * Free web metadata lookup (Wikipedia, Open Library, Google Books,
 * plus best-effort Digikala / IranKetab / 30book scrapers).
 * Prefers Persian-script results when the query is Persian.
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
  TitleOriginal: string;
  PageCount: string;
  OriginalLanguage: string;
  Source: string;
  Confidence: number;
};

const EMPTY_EXTRA = { TitleOriginal: "", PageCount: "", OriginalLanguage: "" };

function pickPages(value: unknown): string {
  const n = Number(toLatinDigits(String(value ?? "")).match(/\d{2,5}/)?.[0] ?? NaN);
  return Number.isFinite(n) && n > 0 && n < 20000 ? String(n) : "";
}

/** One suggestion per listed publisher so the user can pick the right edition. */
function splitByPublisher(item: BookLookupSuggestion, max = 4): BookLookupSuggestion[] {
  const names = item.Publisher.replace(/\)\s+(?=[^\s،,)])/g, ")، ").split(/\s*(?:،|,|;|؛|\n)\s*|\s+و\s+(?=نشر|انتشارات)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
  const unique = Array.from(new Set(names));
  if (unique.length <= 1) return [item];
  return unique.slice(0, max).map((Publisher, i) => ({
    ...item,
    Publisher,
    Confidence: item.Confidence - i * 0.01,
  }));
}

const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function hasArabicScript(value: string) {
  return ARABIC_SCRIPT.test(value);
}

function arabicScriptRatio(value: string) {
  const chars = value.replace(/\s+/g, "");
  if (!chars) return 0;
  let hits = 0;
  for (const ch of chars) {
    if (ARABIC_SCRIPT.test(ch)) hits += 1;
  }
  return hits / chars.length;
}

function isPersianQuery(query: string) {
  return arabicScriptRatio(query) >= 0.35;
}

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

/** Prefer Persian-script names; drop heavy Latin transliteration when Persian ones exist. */
function preferPersianNames(names: string[]): string {
  const persian = names.filter((n) => arabicScriptRatio(n) >= 0.4);
  const chosen = persian.length > 0 ? persian : names;
  return chosen.slice(0, 3).join("، ");
}

function scorePersianFit(
  item: BookLookupSuggestion,
  wantPersian: boolean,
): number {
  if (!wantPersian) return 0;
  let bonus = 0;
  const titleRatio = arabicScriptRatio(item.Title);
  const authorRatio = arabicScriptRatio(item.Author);
  bonus += titleRatio * 0.35;
  bonus += authorRatio * 0.25;
  if (item.Language === "fa" || item.Language === "per" || item.Language === "fas") {
    bonus += 0.2;
  }
  if (titleRatio < 0.2 && hasArabicScript(item.Title) === false) bonus -= 0.15;
  if (authorRatio > 0 && authorRatio < 0.15) bonus -= 0.2;
  return bonus;
}

async function lookupOpenLibrary(
  query: string,
  preferPersian: boolean,
): Promise<BookLookupSuggestion[]> {
  const url = new URL("https://openlibrary.org/search.json");
  url.searchParams.set("q", preferPersian ? `${query} language:per` : query);
  url.searchParams.set("limit", "8");
  url.searchParams.set(
    "fields",
    "key,title,author_name,publisher,isbn,first_publish_year,language,cover_i,number_of_pages_median,original_title",
  );

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    docs?: Array<Record<string, unknown>>;
  };

  let docs = data.docs ?? [];
  if (preferPersian && docs.length < 2) {
    const fallbackUrl = new URL("https://openlibrary.org/search.json");
    fallbackUrl.searchParams.set("q", query);
    fallbackUrl.searchParams.set("limit", "8");
    fallbackUrl.searchParams.set(
      "fields",
      "key,title,author_name,publisher,isbn,first_publish_year,language,cover_i,number_of_pages_median,original_title",
    );
    const fallback = await fetch(fallbackUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (fallback.ok) {
      const fb = (await fallback.json()) as {
        docs?: Array<Record<string, unknown>>;
      };
      docs = [...docs, ...(fb.docs ?? [])];
    }
  }

  return docs.slice(0, 8).flatMap((doc, index) => {
    const isbns = asList(doc.isbn);
    const coverId =
      typeof doc.cover_i === "number" ? doc.cover_i : Number(doc.cover_i);
    const langs = asList(doc.language);
    const lang =
      langs.find((l) => l === "per" || l === "fa" || l === "fas") ??
      langs[0] ??
      "";
    const base: BookLookupSuggestion = {
      ...EMPTY_EXTRA,
      TitleOriginal: String(doc.original_title ?? "").trim(),
      PageCount: pickPages(doc.number_of_pages_median),
      Title: String(doc.title ?? "").trim(),
      Author: preferPersianNames(asList(doc.author_name)),
      Publisher: asList(doc.publisher).slice(0, 3).join("، "),
      Translator: "",
      ISBN:
        isbns.find((v) => v.replace(/\D/g, "").length >= 10) ?? isbns[0] ?? "",
      PublishYear: pickYear(doc.first_publish_year),
      Language: lang === "per" ? "fa" : lang,
      Description: "",
      CoverURL:
        Number.isFinite(coverId) && coverId > 0
          ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
          : "",
      Source: "openlibrary",
      Confidence: Math.max(0.4, 0.9 - index * 0.07),
    };
    return splitByPublisher(base, 3);
  });
}

async function lookupGoogleBooks(
  query: string,
  preferPersian: boolean,
): Promise<BookLookupSuggestion[]> {
  async function fetchOnce(langRestrict?: string) {
    const url = new URL("https://www.googleapis.com/books/v1/volumes");
    url.searchParams.set("q", query);
    url.searchParams.set("maxResults", "8");
    url.searchParams.set("printType", "books");
    if (langRestrict) url.searchParams.set("langRestrict", langRestrict);
    const key = process.env.GOOGLE_BOOKS_API_KEY?.trim();
    if (key) url.searchParams.set("key", key);

    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [] as BookLookupSuggestion[];
    const data = (await res.json()) as {
      items?: Array<{
        volumeInfo?: Record<string, unknown>;
      }>;
    };

    return (data.items ?? []).map((item, index) => {
      const info = item.volumeInfo ?? {};
      const industry = Array.isArray(info.industryIdentifiers)
        ? (info.industryIdentifiers as Array<{
            type?: string;
            identifier?: string;
          }>)
        : [];
      const isbn13 = industry.find((x) => x.type === "ISBN_13")?.identifier;
      const isbn10 = industry.find((x) => x.type === "ISBN_10")?.identifier;
      const imageLinks =
        info.imageLinks && typeof info.imageLinks === "object"
          ? (info.imageLinks as Record<string, string>)
          : {};
      return {
        ...EMPTY_EXTRA,
        PageCount: pickPages(info.pageCount),
        Title: String(info.title ?? "").trim(),
        Author: preferPersianNames(asList(info.authors)),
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
        Confidence: Math.max(0.38, 0.86 - index * 0.07),
      };
    });
  }

  if (preferPersian) {
    const fa = await fetchOnce("fa");
    if (fa.length >= 2) return fa;
    const all = await fetchOnce();
    return [...fa, ...all];
  }
  return fetchOnce();
}

const WIKI_UA = "Mokuroku/1.0 (personal library app)";
const LOOKUP_UA =
  "Mokuroku/1.0 (personal library app; +https://github.com/mokuroku)";

function toLatinDigits(value: string) {
  return value
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function cleanWikiValue(raw: string): string {
  let v = raw
    .replace(/\{\{\s*(?:سخ|br|-)\s*\}\}/gi, "، ")
    .replace(/\{\{\s*(?:plainlist|ubl|unbulleted list)\s*\|/gi, "، ")
    .replace(/\n\s*\*+\s*/g, "، ");
  for (let i = 0; i < 3; i += 1) v = v.replace(/\{\{[^{}]*\}\}/g, " ");
  return v
    .replace(/<ref[^>]*\/>/gi, " ")
    .replace(/<ref[\s\S]*?<\/ref>/gi, " ")
    .replace(/<br\s*\/?>/gi, "، ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[https?:[^\s\]]+\s*([^\]]*)\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s،,;]+|[\s،,;]+$/g, "")
    .trim();
}

function infoboxField(wikitext: string, keys: string[]): string {
  for (const key of keys) {
    const re = new RegExp(
      "^[ \\t]*\\|[ \\t]*" +
        key +
        "[ \\t]*=[ \\t]*([^\\n]*(?:\\n(?![ \\t]*[|}])[^\\n]*)*)",
      "im",
    );
    const m = wikitext.match(re);
    if (m) {
      const cleaned = cleanWikiValue(m[1] ?? "");
      if (cleaned) return cleaned;
    }
  }
  return "";
}

function wikiYear(value: string): string {
  const v = toLatinDigits(value);
  const greg = v.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  if (greg) return greg[1]!;
  const jalali = v.match(/\b(1[34]\d{2})\b/);
  return jalali ? String(Number(jalali[1]) + 621) : "";
}

const BOOK_INFOBOX =
  /\{\{\s*(جعبه اطلاعات (کتاب|رمان|داستان|مجموعه|اثر ادبی)|infobox (book|novel|short story|poem))/i;
const BOOK_WORDS = /(کتاب|رمان|داستان|مجموعه|شعر|novel|book|collection)/i;

function cleanQuery(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[؟?!؛:«»"“”()\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleKey(value: string): string {
  return cleanQuery(value)
    .replace(/[\u200c\u200b\s]+/g, "")
    .replace(/[،,.\-–—]/g, "")
    .toLocaleLowerCase("fa");
}

/** Tokens that rarely distinguish book titles (Persian + English). */
const TITLE_STOPWORDS = new Set([
  "و",
  "از",
  "در",
  "به",
  "با",
  "را",
  "که",
  "این",
  "آن",
  "یک",
  "یا",
  "تا",
  "بر",
  "برای",
  "کتاب",
  "the",
  "a",
  "an",
  "of",
  "and",
  "in",
  "on",
  "to",
  "for",
  "by",
  "book",
]);

function meaningfulTitleTokens(value: string): string[] {
  return cleanQuery(value)
    .toLocaleLowerCase("fa")
    .split(/[\s\u200c\u200b]+/)
    .map((t) => t.replace(/[،,.\!\?\-–—:;]/g, "").trim())
    .filter((t) => t.length >= 2 && !TITLE_STOPWORDS.has(t));
}

/**
 * 0..1 title relevance using compact key equality/includes and token overlap.
 * Wrong titles (e.g. «صد سال تنهایی» for «درک و دریافت موسیقی») score near 0.
 */
function titleRelevanceScore(query: string, title: string): number {
  const qKey = titleKey(query);
  const tKey = titleKey(title);
  if (!qKey || !tKey) return 0;
  if (qKey === tKey) return 1;
  if (qKey.length >= 4 && tKey.length >= 4) {
    if (tKey.includes(qKey) || qKey.includes(tKey)) {
      const shorter = Math.min(qKey.length, tKey.length);
      const longer = Math.max(qKey.length, tKey.length);
      return Math.min(0.95, 0.55 + (shorter / longer) * 0.4);
    }
  }

  const qTokens = meaningfulTitleTokens(query);
  const tTokens = meaningfulTitleTokens(title);
  if (qTokens.length === 0) return tKey.includes(qKey) || qKey.includes(tKey) ? 0.4 : 0.15;

  const tSet = new Set(tTokens);
  let hits = 0;
  for (const tok of qTokens) {
    if (tSet.has(tok)) {
      hits += 1;
      continue;
    }
    // Soft match only for longer stems as a shared prefix (not infix),
    // so Persian plural fragments like «هایی» never hit «تنهایی».
    for (const tt of tTokens) {
      const [shorter, longer] =
        tok.length <= tt.length ? [tok, tt] : [tt, tok];
      if (shorter.length >= 5 && longer.startsWith(shorter)) {
        hits += 0.7;
        break;
      }
    }
  }
  const overlap = hits / qTokens.length;
  if (overlap <= 0) return 0;
  return Math.min(0.92, 0.12 + overlap * 0.8);
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const code = Number.parseInt(h, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function absUrl(base: string, maybe: string): string {
  const src = maybe.trim();
  if (!src) return "";
  try {
    return new URL(src, base).toString();
  } catch {
    return src.startsWith("//") ? `https:${src}` : src;
  }
}

function emptySuggestion(
  partial: Partial<BookLookupSuggestion> & Pick<BookLookupSuggestion, "Title" | "Source" | "Confidence">,
): BookLookupSuggestion {
  return {
    ...EMPTY_EXTRA,
    Author: "",
    Publisher: "",
    Translator: "",
    ISBN: "",
    PublishYear: "",
    Language: "fa",
    Description: "",
    CoverURL: "",
    ...partial,
  };
}

/** Digikala product search — API first, HTML fallback; empty on any failure. */
async function lookupDigikala(query: string): Promise<BookLookupSuggestion[]> {
  try {
    const headers = {
      Accept: "application/json, text/html;q=0.8,*/*;q=0.5",
      "User-Agent": LOOKUP_UA,
      Origin: "https://www.digikala.com",
      Referer: "https://www.digikala.com/",
    };
    const apiUrl = new URL("https://api.digikala.com/v1/search/");
    apiUrl.searchParams.set("q", query);
    apiUrl.searchParams.set("page", "1");

    const apiRes = await fetch(apiUrl, {
      headers,
      signal: AbortSignal.timeout(10000),
      redirect: "follow",
    });
    if (apiRes.ok) {
      const ctype = apiRes.headers.get("content-type") ?? "";
      if (ctype.includes("json")) {
        const data = (await apiRes.json()) as {
          data?: { products?: Array<Record<string, unknown>> };
        };
        const products = data.data?.products ?? [];
        return products.slice(0, 8).flatMap((product, index) => {
          const title = String(
            product.title_fa ?? product.title ?? product.persian_title ?? "",
          ).trim();
          if (!title) return [];
          const images =
            product.images && typeof product.images === "object"
              ? (product.images as Record<string, unknown>)
              : {};
          const main =
            images.main && typeof images.main === "object"
              ? (images.main as Record<string, unknown>)
              : {};
          const cover =
            String(main.url ?? "") ||
            (Array.isArray(main.urls) ? String(main.urls[0] ?? "") : "") ||
            String(
              (product as { image?: { url?: string } }).image?.url ?? "",
            );
          const props = Array.isArray(product.properties)
            ? (product.properties as Array<{ title?: string; values?: string[] }>)
            : [];
          const authorProp = props.find((p) =>
            /نویس|مولف|مؤلف|author/i.test(String(p.title ?? "")),
          );
          const publisherProp = props.find((p) =>
            /ناشر|publisher/i.test(String(p.title ?? "")),
          );
          return [
            emptySuggestion({
              Title: title.replace(/^کتاب\s+/u, "").trim() || title,
              Author: (authorProp?.values ?? []).filter(Boolean).join("، "),
              Publisher: (publisherProp?.values ?? []).filter(Boolean).join("، "),
              CoverURL: cover,
              Language: "fa",
              Source: "digikala",
              Confidence: Math.max(0.42, 0.78 - index * 0.05),
            }),
          ];
        });
      }
    }

    // HTML fallback: look for embedded product JSON snippets.
    const htmlUrl = new URL("https://www.digikala.com/search/");
    htmlUrl.searchParams.set("q", query);
    const htmlRes = await fetch(htmlUrl, {
      headers: { Accept: "text/html", "User-Agent": LOOKUP_UA },
      signal: AbortSignal.timeout(10000),
    });
    if (!htmlRes.ok) return [];
    const html = await htmlRes.text();
    const out: BookLookupSuggestion[] = [];
    const titleFaRe = /"title_fa"\s*:\s*"((?:\\.|[^"\\])*)"/g;
    let m: RegExpExecArray | null;
    while ((m = titleFaRe.exec(html)) && out.length < 8) {
      const title = JSON.parse(`"${m[1]}"`) as string;
      if (!title?.trim()) continue;
      out.push(
        emptySuggestion({
          Title: title.replace(/^کتاب\s+/u, "").trim() || title.trim(),
          Language: "fa",
          Source: "digikala",
          Confidence: Math.max(0.4, 0.72 - out.length * 0.05),
        }),
      );
    }
    return out;
  } catch {
    return [];
  }
}

/** IranKetab search/result pages — empty on any failure. */
async function lookupIranKetab(query: string): Promise<BookLookupSuggestion[]> {
  try {
    const headers = {
      Accept: "text/html, application/json;q=0.9,*/*;q=0.5",
      "User-Agent": LOOKUP_UA,
    };
    const encoded = encodeURIComponent(cleanQuery(query));
    const urls = [
      `https://www.iranketab.ir/result/${encoded}`,
      `https://www.iranketab.ir/search/book?q=${encoded}`,
    ];

    let html = "";
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          headers,
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) continue;
        const body = await res.text();
        if (body.trim().startsWith("{")) {
          try {
            const data = JSON.parse(body) as {
              data?: { content?: string };
            };
            html = String(data.data?.content ?? "");
          } catch {
            html = "";
          }
        } else {
          html = body;
        }
        if (/\/book\/\d+/i.test(html)) break;
      } catch {
        /* try next */
      }
    }
    if (!html) return [];

    const out: BookLookupSuggestion[] = [];
    const seen = new Set<string>();
    const cardRe =
      /<a[^>]+href="(\/book\/\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    let card: RegExpExecArray | null;
    while ((card = cardRe.exec(html)) && out.length < 8) {
      const body = card[2] ?? "";
      if (!/fa-book/i.test(body)) continue;
      const href = card[1] ?? "";
      if (seen.has(href)) continue;
      seen.add(href);

      const titleMatch = body.match(
        /fa-book[^>]*>\s*<\/i>\s*([^<]+)|fa-book[^>]*>\s*([^<]+)/i,
      );
      let title = stripHtml(
        (titleMatch?.[1] || titleMatch?.[2] || "").replace(/^<\/i>/i, ""),
      );
      title = title.replace(/^کتاب\s+/u, "").trim();
      if (!title) continue;

      const lines = Array.from(
        body.matchAll(
          /<div[^>]*class="[^"]*truncate[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
        ),
      )
        .map((x) => stripHtml(x[1] ?? ""))
        .filter(Boolean);

      // lines: [title, optional subtitle, author]
      const author =
        lines.find(
          (l, i) =>
            i > 0 &&
            l !== title &&
            !/^\(/.test(l) &&
            !/ویراست|جلد|چاپ/u.test(l),
        ) ?? "";

      const img =
        body.match(/<img[^>]+src="([^"]+)"/i)?.[1] ??
        body.match(/src="(https:\/\/img\.iranketab\.ir[^"]+)"/i)?.[1] ??
        "";

      // Publisher rarely appears on result cards; leave empty when unknown.
      out.push(
        emptySuggestion({
          Title: title,
          Author: author,
          CoverURL: absUrl("https://www.iranketab.ir", img),
          Language: "fa",
          Source: "iranketab",
          Confidence: Math.max(0.45, 0.82 - out.length * 0.04),
        }),
      );
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Parse 30book SEO slugs:
 * /book/123/کتاب-{title}-اثر-{author}-ناشر-{publisher}
 */
function parse30BookSlug(href: string): {
  Title: string;
  Author: string;
  Publisher: string;
} | null {
  let path = href;
  try {
    path = decodeURIComponent(href);
  } catch {
    /* keep raw */
  }
  path = path
    .replace(/&#x([0-9a-f]+);/gi, (_, h) =>
      String.fromCharCode(Number.parseInt(h, 16)),
    )
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

  const m = path.match(/\/book\/\d+\/([^?#]*)/);
  if (!m) return null;
  let slug = (m[1] ?? "").replace(/\/+$/, "");
  if (!slug) return null;
  slug = slug.replace(/^کتاب-/, "");

  let title = slug;
  let author = "";
  let publisher = "";
  const pubIdx = slug.lastIndexOf("-ناشر-");
  if (pubIdx >= 0) {
    publisher = slug.slice(pubIdx + "-ناشر-".length).replace(/-/g, " ").trim();
    slug = slug.slice(0, pubIdx);
  }
  const authIdx = slug.lastIndexOf("-اثر-");
  if (authIdx >= 0) {
    author = slug.slice(authIdx + "-اثر-".length).replace(/-/g, " ").trim();
    title = slug.slice(0, authIdx).replace(/-/g, " ").trim();
  } else {
    title = slug.replace(/-/g, " ").trim();
  }
  title = title.replace(/^کتاب\s+/u, "").trim();
  if (!title) return null;
  return { Title: title, Author: author, Publisher: publisher };
}

/** 30book search pages — empty on any failure. */
async function lookup30Book(query: string): Promise<BookLookupSuggestion[]> {
  try {
    const headers = {
      Accept: "text/html",
      "User-Agent": LOOKUP_UA,
    };
    const cleaned = cleanQuery(query);
    const encoded = encodeURIComponent(cleaned);
    const dashed = encodeURIComponent(cleaned.replace(/\s+/g, "-"));
    const urls = [
      `https://www.30book.com/?s=${encoded}&post_type=product`,
      `https://www.30book.com/search/${encoded}`,
      `https://www.30book.com/search/${dashed}`,
      `https://www.30book.com/?s=${encoded}`,
    ];

    let html = "";
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          headers,
          signal: AbortSignal.timeout(12000),
          redirect: "follow",
        });
        if (!res.ok) continue;
        const body = await res.text();
        if (/\/book\/\d+/i.test(body)) {
          html = body;
          break;
        }
        if (!html && body.length > 1000) html = body;
      } catch {
        /* try next */
      }
    }
    if (!html) return [];

    const out: BookLookupSuggestion[] = [];
    const seen = new Set<string>();
    const linkRe = /href="(\/book\/\d+\/[^"]+)"/gi;
    let link: RegExpExecArray | null;
    while ((link = linkRe.exec(html)) && out.length < 10) {
      const href = link[1] ?? "";
      const idMatch = href.match(/\/book\/(\d+)/);
      const id = idMatch?.[1] ?? href;
      if (seen.has(id)) continue;
      const parsed = parse30BookSlug(href);
      if (!parsed) continue;
      // Skip obviously unrelated homepage noise when the query is specific.
      const rel = titleRelevanceScore(query, parsed.Title);
      const qTokens = meaningfulTitleTokens(query);
      if (qTokens.length >= 2 && rel < 0.25) continue;
      seen.add(id);

      // Cover often sits near the link; best-effort nearby img.
      const idx = link.index ?? 0;
      const window = html.slice(Math.max(0, idx - 400), idx + 900);
      const img =
        window.match(
          /(?:src|data-src)="(\/Media\/[^"]+|https?:\/\/[^"]*30book[^"]*)"/i,
        )?.[1] ?? "";

      out.push(
        emptySuggestion({
          Title: parsed.Title,
          Author: parsed.Author,
          Publisher: parsed.Publisher,
          CoverURL: absUrl("https://www.30book.com", img),
          Language: "fa",
          Source: "30book",
          Confidence: Math.max(0.4, 0.76 - out.length * 0.04) + rel * 0.1,
        }),
      );
    }
    return out;
  } catch {
    return [];
  }
}

function joinNames(value: string): string {
  return value
    .split(/\s*(?:،|,|;|؛|\sو\s|\sand\s|&)\s*/i)
    .map((n) => n.trim())
    .filter(Boolean)
    .join("، ");
}

type WikiPage = {
  title?: string;
  index?: number;
  extract?: string;
  thumbnail?: { source?: string };
  revisions?: Array<{ slots?: { main?: { "*"?: string; content?: string } } }>;
};

async function wikiImageUrl(lang: "fa" | "en", fileName: string): Promise<string> {
  const name = fileName.replace(/^(?:پرونده|تصویر|file|image)\s*:/i, "").trim();
  if (!name) return "";
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  const params: Record<string, string> = {
    action: "query",
    format: "json",
    titles: `File:${name}`,
    prop: "imageinfo",
    iiprop: "url",
    iiurlwidth: "400",
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": WIKI_UA },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return "";
    const data = (await res.json()) as {
      query?: { pages?: Record<string, { imageinfo?: Array<{ thumburl?: string; url?: string }> }> };
    };
    const info = Object.values(data.query?.pages ?? {})[0]?.imageinfo?.[0];
    return info?.thumburl || info?.url || "";
  } catch {
    return "";
  }
}

async function lookupWikipediaLang(
  query: string,
  lang: "fa" | "en",
): Promise<BookLookupSuggestion[]> {
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  const params: Record<string, string> = {
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: query,
    gsrlimit: "10",
    prop: "pageimages|extracts|revisions",
    piprop: "thumbnail",
    pithumbsize: "400",
    exintro: "1",
    explaintext: "1",
    exchars: "900",
    exlimit: "max",
    rvprop: "content",
    rvslots: "main",
    rvsection: "0",
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": WIKI_UA },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { query?: { pages?: Record<string, WikiPage> } };
  const pages = Object.values(data.query?.pages ?? {}).sort(
    (a, b) => (a.index ?? 99) - (b.index ?? 99),
  );

  const wanted = titleKey(query);
  const candidates: Array<{ page: WikiPage; wikitext: string; isBook: boolean }> = [];
  for (const page of pages) {
    const rev = page.revisions?.[0]?.slots?.main;
    const wikitext = rev?.["*"] ?? rev?.content ?? "";
    candidates.push({ page, wikitext, isBook: BOOK_INFOBOX.test(wikitext) });
  }
  const hasBookPage = candidates.some((c) => c.isBook);

  const out: Array<BookLookupSuggestion & { imageFile: string }> = [];
  for (const { page, wikitext, isBook } of candidates) {
    const title = (page.title ?? "").replace(/\s*\((?:[^)]*)\)\s*$/, "").trim();
    if (!title) continue;
    const extract = (page.extract ?? "").trim();
    if (hasBookPage ? !isBook : !BOOK_WORDS.test(extract.slice(0, 160))) continue;

    const author = joinNames(
      infoboxField(wikitext, ["نویسندگان", "نویسنده", "authors?", "writer"]),
    );
    const translator = joinNames(
      infoboxField(wikitext, ["مترجمان", "مترجم", "translators?"]),
    );
    const publisher = infoboxField(wikitext, [
      "ناشر",
      "publisher",
      "ناشر فارسی",
    ]);
    const isbn = toLatinDigits(
      infoboxField(wikitext, ["شابک", "isbn", "ISBN"]),
    ).replace(/[^0-9Xx-]/g, "");
    const pubDate = infoboxField(wikitext, [
      "تاریخ انتشار",
      "سال انتشار",
      "تاریخ نشر",
      "pub_date",
      "release_date",
      "published",
      "publication_date",
    ]);
    const langField = infoboxField(wikitext, ["زبان", "language"]);
    const titleOriginal = infoboxField(wikitext, [
      "عنوان اصلی",
      "نام اصلی",
      "عنوان به زبان اصلی",
      "title_orig",
      "orig_title",
    ]);
    const pages = pickPages(
      infoboxField(wikitext, ["تعداد صفحات", "صفحات", "شمار صفحات", "pages"]),
    );
    const origLang = /فارسی|persian|farsi/i.test(langField)
      ? "fa"
      : /انگلیسی|english/i.test(langField)
        ? "en"
        : /فرانسوی|french/i.test(langField)
          ? "fr"
          : /آلمانی|german/i.test(langField)
            ? "de"
            : /روسی|russian/i.test(langField)
              ? "ru"
              : /عربی|arabic/i.test(langField)
                ? "ar"
                : /اسپانیایی|spanish/i.test(langField)
                  ? "es"
                  : /ژاپنی|japanese/i.test(langField)
                    ? "ja"
                    : "";
    const language = hasArabicScript(title)
      ? "fa"
      : /فارسی|persian|farsi/i.test(langField)
        ? "fa"
        : "en";

    const key = titleKey(title);
    const match = key === wanted ? 0.6 : key.includes(wanted) || wanted.includes(key) ? 0.25 : 0;
    out.push({
      Title: title,
      Author: author,
      Publisher: publisher,
      Translator: translator,
      ISBN: isbn,
      PublishYear: wikiYear(pubDate),
      Language: language,
      Description: extract,
      CoverURL: page.thumbnail?.source ?? "",
      TitleOriginal: titleOriginal && titleOriginal !== title ? titleOriginal : "",
      PageCount: pages,
      OriginalLanguage: origLang,
      Source: `wikipedia-${lang}`,
      Confidence: (isBook ? 1.0 : 0.55) + match - out.length * 0.03,
      imageFile: infoboxField(wikitext, ["تصویر", "image", "cover"]),
    });
    if (out.length >= 5) break;
  }

  await Promise.all(
    out.slice(0, 3).map(async (item) => {
      if (item.CoverURL || !item.imageFile) return;
      item.CoverURL = await wikiImageUrl(lang, item.imageFile);
    }),
  );
  return out.flatMap(({ imageFile, ...rest }) => {
    void imageFile;
    return splitByPublisher(rest);
  });
}

async function lookupWikipedia(query: string): Promise<BookLookupSuggestion[]> {
  const cleaned = cleanQuery(query);
  const variants = Array.from(
    new Set([cleaned, cleaned.replace(/\u200c/g, " ").replace(/\s+/g, " ")]),
  );
  let fa: BookLookupSuggestion[] = [];
  for (const v of variants) {
    try {
      fa = await lookupWikipediaLang(v, "fa");
    } catch {
      fa = [];
    }
    if (fa.some((x) => x.Confidence >= 1)) break;
  }
  const strong = fa.filter((x) => x.Confidence >= 1).length;
  if (strong >= 2) return fa;
  let en: BookLookupSuggestion[] = [];
  try {
    en = await lookupWikipediaLang(cleaned, "en");
  } catch {
    en = [];
  }
  return [...fa, ...en];
}

function dedupeSuggestions(
  items: BookLookupSuggestion[],
  wantPersian: boolean,
  query = "",
): BookLookupSuggestion[] {
  const seen = new Set<string>();
  const out: BookLookupSuggestion[] = [];
  const qTokens = meaningfulTitleTokens(query);
  const requireTitleOverlap = qTokens.length >= 2;

  for (const item of items) {
    if (!item.Title) continue;
    const relevance = query ? titleRelevanceScore(query, item.Title) : 0.5;
    // Drop near-zero title overlap when the query has enough signal.
    if (requireTitleOverlap && relevance < 0.08) continue;

    const key = `${item.Title}|${item.Author}|${item.ISBN}|${item.Publisher}`
      .toLocaleLowerCase("fa")
      .replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);

    let confidence =
      item.Confidence + scorePersianFit(item, wantPersian) + relevance * 0.55;
    // Heavy penalty for weak title match so unrelated bestsellers cannot win.
    if (requireTitleOverlap && relevance < 0.22) {
      confidence -= 0.55;
    } else if (requireTitleOverlap && relevance < 0.4) {
      confidence -= 0.2;
    }

    out.push({
      ...item,
      Confidence: confidence,
    });
  }
  return out.sort((a, b) => b.Confidence - a.Confidence).slice(0, 12);
}

const FILLABLE = [
  "ISBN",
  "PageCount",
  "CoverURL",
  "PublishYear",
  "TitleOriginal",
  "Description",
] as const;

/** Fill gaps on each result from other sources that describe the same title. */
function enrichFromPeers(items: BookLookupSuggestion[]): BookLookupSuggestion[] {
  return items.map((item) => {
    const key = titleKey(item.Title);
    if (!key) return item;
    const peers = items.filter(
      (o) => o !== item && o.Source !== item.Source && titleKey(o.Title) === key,
    );
    if (peers.length === 0) return item;
    const next = { ...item };
    for (const field of FILLABLE) {
      if (next[field]) continue;
      const found = peers.find((p) => p[field])?.[field];
      if (found) next[field] = found;
    }
    return next;
  });
}

const LOOKUP_CACHE_TTL_MS = 10 * 60 * 1000;
const LOOKUP_CACHE_MAX = 200;
const lookupCache = new Map<
  string,
  { at: number; value: BookLookupSuggestion[] }
>();

export async function lookupBookMetadata(
  query: string,
): Promise<BookLookupSuggestion[]> {
  const q = query.trim().slice(0, 200);
  if (q.length < 2) return [];
  const cacheKey = q.toLowerCase();
  const cached = lookupCache.get(cacheKey);
  if (cached && Date.now() - cached.at < LOOKUP_CACHE_TTL_MS) {
    return cached.value;
  }
  const value = await lookupBookMetadataUncached(q);
  if (value.length > 0) {
    if (lookupCache.size >= LOOKUP_CACHE_MAX) {
      const oldest = lookupCache.keys().next().value;
      if (oldest !== undefined) lookupCache.delete(oldest);
    }
    lookupCache.set(cacheKey, { at: Date.now(), value });
  }
  return value;
}

async function lookupBookMetadataUncached(
  q: string,
): Promise<BookLookupSuggestion[]> {
  const wantPersian = isPersianQuery(q);

  const settled = await Promise.allSettled([
    lookupWikipedia(q),
    lookupOpenLibrary(q, wantPersian),
    lookupGoogleBooks(q, wantPersian),
    lookupDigikala(q),
    lookupIranKetab(q),
    lookup30Book(q),
  ]);

  const merged: BookLookupSuggestion[] = [];
  for (const result of settled) {
    if (result.status === "fulfilled") merged.push(...result.value);
  }
  return dedupeSuggestions(enrichFromPeers(merged), wantPersian, q);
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
              "Extract bibliographic fields from a book cover photo. Return JSON with keys: Title, Author, Publisher, Translator, ISBN, PublishYear, Language, Description. Use empty string when unknown. Always prefer Persian (Farsi) script when the cover text is Persian — never transliterate into Latin.",
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Read this book cover and extract metadata in the original script.",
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
      ...EMPTY_EXTRA,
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
