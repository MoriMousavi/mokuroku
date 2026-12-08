/**
 * Built-in Genre Groups + Genres for Mokuroku.
 * Stable IDs keep seed idempotent across restarts / re-publishes.
 * Genre = style/kind of work — independent of Book Type and subject categories.
 */

export type SeedGenre = {
  GenreID: string;
  Title: string;
  Description?: string;
};

export type SeedGenreGroup = {
  GenreGroupID: string;
  Title: string;
  Description?: string;
  genres: SeedGenre[];
};

export const GENRE_SEED_GROUPS: SeedGenreGroup[] = [
  {
    GenreGroupID: "gg-narrative",
    Title: "داستانی",
    Description: "ژانرهای روایی و داستانی",
    genres: [
      { GenreID: "g-narrative-romance", Title: "عاشقانه" },
      { GenreID: "g-narrative-crime", Title: "جنایی" },
      { GenreID: "g-narrative-mystery", Title: "معمایی" },
      { GenreID: "g-narrative-detective", Title: "پلیسی" },
      { GenreID: "g-narrative-historical", Title: "تاریخی" },
      { GenreID: "g-narrative-scifi", Title: "علمی‌تخیلی" },
      { GenreID: "g-narrative-fantasy", Title: "فانتزی" },
      { GenreID: "g-narrative-horror", Title: "وحشت" },
      { GenreID: "g-narrative-adventure", Title: "ماجراجویی" },
      { GenreID: "g-narrative-psychological", Title: "روان‌شناختی" },
      { GenreID: "g-narrative-social", Title: "اجتماعی" },
      { GenreID: "g-narrative-humor", Title: "طنز" },
      { GenreID: "g-narrative-political", Title: "سیاسی" },
      { GenreID: "g-narrative-magical-realism", Title: "رئالیسم جادویی" },
    ],
  },
  {
    GenreGroupID: "gg-dramatic",
    Title: "نمایشی",
    Description: "ژانرهای نمایشی و تئاتری",
    genres: [
      { GenreID: "g-dramatic-tragedy", Title: "تراژدی" },
      { GenreID: "g-dramatic-comedy", Title: "کمدی" },
      { GenreID: "g-dramatic-drama", Title: "درام" },
      { GenreID: "g-dramatic-melodrama", Title: "ملودرام" },
      { GenreID: "g-dramatic-absurd", Title: "ابزورد" },
    ],
  },
  {
    GenreGroupID: "gg-poetry",
    Title: "شعر",
    Description: "ژانرهای شعری",
    genres: [
      { GenreID: "g-poetry-lyric", Title: "غنایی" },
      { GenreID: "g-poetry-epic", Title: "حماسی" },
      { GenreID: "g-poetry-didactic", Title: "تعلیمی" },
      { GenreID: "g-poetry-mystic", Title: "عرفانی" },
      { GenreID: "g-poetry-romance", Title: "عاشقانه" },
    ],
  },
  {
    GenreGroupID: "gg-nonfiction",
    Title: "غیرداستانی",
    Description: "ژانرهای غیرداستانی و مستند",
    genres: [
      { GenreID: "g-nonfiction-documentary", Title: "مستند" },
      { GenreID: "g-nonfiction-analytical", Title: "تحلیلی" },
      { GenreID: "g-nonfiction-critical", Title: "انتقادی" },
      { GenreID: "g-nonfiction-narrative", Title: "روایی" },
      { GenreID: "g-nonfiction-travel", Title: "سفرنامه‌ای" },
      { GenreID: "g-nonfiction-memoir", Title: "خاطره‌نگارانه" },
    ],
  },
];

/**
 * Maps legacy GenresJson catalog keys (from book-catalogs GENRES) onto seed GenreIDs.
 * Unmapped legacy values stay as free-text titles until an admin links them.
 */
export const LEGACY_GENRE_KEY_TO_ID: Record<string, string> = {
  romance: "g-narrative-romance",
  mystery: "g-narrative-mystery",
  thriller: "g-narrative-crime",
  fantasy: "g-narrative-fantasy",
  scifi: "g-narrative-scifi",
  horror: "g-narrative-horror",
  historical: "g-narrative-historical",
  humor: "g-narrative-humor",
  drama: "g-dramatic-drama",
  adventure: "g-narrative-adventure",
};
