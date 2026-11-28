import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

/**
 * Local SQLite for slice development — no Neon/Postgres required yet.
 * Default file: ./data/mokuroku.dev.sqlite
 */
function resolveSqlitePath() {
  const fromEnv = process.env.SQLITE_PATH;
  if (fromEnv && fromEnv.trim().length > 0) {
    return path.isAbsolute(fromEnv)
      ? fromEnv
      : path.join(/*turbopackIgnore: true*/ process.cwd(), fromEnv);
  }
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "mokuroku.dev.sqlite");
}

const sqlitePath = resolveSqlitePath();
fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });

const sqlite = new Database(sqlitePath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");
sqlite.pragma("busy_timeout = 5000");
sqlite.pragma("synchronous = NORMAL");
sqlite.pragma("temp_store = MEMORY");
sqlite.pragma("cache_size = -8000");

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS Users (
    UserID TEXT PRIMARY KEY NOT NULL,
    Email TEXT NOT NULL UNIQUE,
    PasswordHash TEXT NOT NULL,
    DisplayName TEXT NOT NULL,
    IsActive INTEGER NOT NULL DEFAULT 1,
    MustChangePassword INTEGER NOT NULL DEFAULT 1,
    TempPasswordExpiresAt TEXT,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS Libraries (
    LibraryID TEXT PRIMARY KEY NOT NULL,
    OwnerUserID TEXT NOT NULL,
    Name TEXT NOT NULL,
    NameModerationStatus TEXT NOT NULL DEFAULT 'ok',
    AccessLevel TEXT NOT NULL DEFAULT 'private',
    IsDefault INTEGER NOT NULL DEFAULT 0,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ShelfSchemes (
    ShelfSchemeID TEXT PRIMARY KEY NOT NULL,
    LibraryID TEXT NOT NULL,
    Name TEXT NOT NULL,
    SchemeKind TEXT NOT NULL DEFAULT 'custom',
    IsDefault INTEGER NOT NULL DEFAULT 0,
    GridColumns INTEGER NOT NULL DEFAULT 1,
    GridRows INTEGER NOT NULL DEFAULT 0,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS Books (
    BookID TEXT PRIMARY KEY NOT NULL,
    LibraryID TEXT NOT NULL,
    Title TEXT NOT NULL,
    Author TEXT NOT NULL DEFAULT '',
    Publisher TEXT NOT NULL DEFAULT '',
    Translator TEXT NOT NULL DEFAULT '',
    ISBN TEXT NOT NULL DEFAULT '',
    PublishYear TEXT NOT NULL DEFAULT '',
    Language TEXT NOT NULL DEFAULT 'fa',
    EditionNote TEXT NOT NULL DEFAULT '',
    Description TEXT NOT NULL DEFAULT '',
    CoverPath TEXT,
    EnrichmentSource TEXT NOT NULL DEFAULT '',
    ShelfID TEXT,
    ReadingStatus TEXT NOT NULL DEFAULT 'unread',
    QueuePriority INTEGER,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_books_library ON Books(LibraryID);
  CREATE INDEX IF NOT EXISTS idx_books_title ON Books(Title);
  CREATE INDEX IF NOT EXISTS idx_books_author ON Books(Author);
`);

const bookAlters = [
  `ALTER TABLE Books ADD COLUMN ReadingStatus TEXT NOT NULL DEFAULT 'unread'`,
  `ALTER TABLE Books ADD COLUMN QueuePriority INTEGER`,
  `ALTER TABLE Books ADD COLUMN Publisher TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN Translator TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN ISBN TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PublishYear TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN Language TEXT NOT NULL DEFAULT 'fa'`,
  `ALTER TABLE Books ADD COLUMN EditionNote TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN Description TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN CoverPath TEXT`,
  `ALTER TABLE Books ADD COLUMN CoverColor TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN EnrichmentSource TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN WorkKind TEXT NOT NULL DEFAULT 'other'`,
  `ALTER TABLE Books ADD COLUMN Characters TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PlotSummary TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN ReaderTakeaways TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PurchaseQueuePriority INTEGER`,
  `ALTER TABLE Books ADD COLUMN TitleFa TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN TitleEn TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN TitleOriginal TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN UserRating REAL`,
  `ALTER TABLE Books ADD COLUMN PurchasedDateTime TEXT`,
  `ALTER TABLE Books ADD COLUMN OriginalLanguage TEXT NOT NULL DEFAULT 'fa'`,
  `ALTER TABLE Books ADD COLUMN SourceLanguage TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN IsTranslation INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE Books ADD COLUMN WorkID TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PrimaryCategory TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN GenresJson TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE Books ADD COLUMN TopicsJson TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE Books ADD COLUMN KeywordsJson TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE Books ADD COLUMN PrintRun TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN EditionNumber TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN VolumeNumber TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN TotalVolumes TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN CoverPriceAmount INTEGER`,
  `ALTER TABLE Books ADD COLUMN CoverPriceCurrency TEXT NOT NULL DEFAULT 'IRR'`,
  `ALTER TABLE Books ADD COLUMN BookFormat TEXT NOT NULL DEFAULT 'print'`,
  `ALTER TABLE Books ADD COLUMN BindingType TEXT NOT NULL DEFAULT 'paperback'`,
  `ALTER TABLE Books ADD COLUMN TrimSize TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PageCount INTEGER`,
  `ALTER TABLE Books ADD COLUMN DurationMinutes INTEGER`,
  `ALTER TABLE Books ADD COLUMN AcquiredDate TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PurchasePriceAmount INTEGER`,
  `ALTER TABLE Books ADD COLUMN PurchasePriceCurrency TEXT NOT NULL DEFAULT 'IRR'`,
  `ALTER TABLE Books ADD COLUMN Bookstore TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN IsGift INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE Books ADD COLUMN GiftFrom TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN StorageLocation TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PhysicalCondition TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PersonalNote TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN ReadingStartedAt TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN ReadingFinishedAt TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN ReadingProgressPercent INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE Books ADD COLUMN ReadingNotes TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN Quotes TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN LastingImpression TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN PersonalEvaluation TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN ChapterCount INTEGER`,
  `ALTER TABLE Books ADD COLUMN StudyIntro TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN CoreIdea TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN StudyCritique TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Books ADD COLUMN StudyConclusion TEXT NOT NULL DEFAULT ''`,
];
for (const stmt of bookAlters) {
  try {
    sqlite.exec(stmt);
  } catch {
    /* column exists */
  }
}

sqlite.exec(`
  UPDATE Books
  SET TitleFa = Title
  WHERE (TitleFa IS NULL OR TitleFa = '') AND Title IS NOT NULL AND Title != ''
`);

/** Backfill WorkID so each existing book is its own work identity. */
sqlite.exec(`
  UPDATE Books
  SET WorkID = BookID
  WHERE WorkID IS NULL OR WorkID = ''
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS ReadingRecords (
    ReadingRecordID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    Status TEXT NOT NULL DEFAULT 'unread',
    StartedAt TEXT NOT NULL DEFAULT '',
    FinishedAt TEXT NOT NULL DEFAULT '',
    ProgressPercent INTEGER NOT NULL DEFAULT 0,
    Rating REAL,
    Notes TEXT NOT NULL DEFAULT '',
    Quotes TEXT NOT NULL DEFAULT '',
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_readingrecords_book
    ON ReadingRecords(BookID);
  CREATE INDEX IF NOT EXISTS idx_readingrecords_active
    ON ReadingRecords(BookID, IsActive);
`);

/** One-time: legacy 1–5 star ratings → 0–10 book scale (×2). */
{
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS AppMeta (
      Key TEXT PRIMARY KEY NOT NULL,
      Value TEXT NOT NULL DEFAULT ''
    )
  `);
  const done = sqlite
    .prepare(`SELECT Value FROM AppMeta WHERE Key = 'rating_scale_v2'`)
    .get() as { Value?: string } | undefined;
  if (!done) {
    sqlite.exec(`
      UPDATE Books
      SET UserRating = UserRating * 2.0
      WHERE UserRating IS NOT NULL AND UserRating >= 1 AND UserRating <= 5
    `);
    sqlite.exec(`
      UPDATE ReadingRecords
      SET Rating = Rating * 2.0
      WHERE Rating IS NOT NULL AND Rating >= 1 AND Rating <= 5
    `);
    sqlite
      .prepare(
        `INSERT OR REPLACE INTO AppMeta (Key, Value) VALUES ('rating_scale_v2', '1')`,
      )
      .run();
  }
}

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS BookContentEntries (
    BookContentEntryID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    Title TEXT NOT NULL,
    EntryType TEXT NOT NULL DEFAULT '',
    Summary TEXT NOT NULL DEFAULT '',
    Notes TEXT NOT NULL DEFAULT '',
    SortOrder INTEGER NOT NULL DEFAULT 0,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bookcontententries_book
    ON BookContentEntries(BookID, SortOrder);
  CREATE TABLE IF NOT EXISTS BookNotes (
    BookNoteID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    BookContentEntryID TEXT,
    Title TEXT NOT NULL DEFAULT '',
    Body TEXT NOT NULL DEFAULT '',
    NoteType TEXT NOT NULL DEFAULT '',
    SortOrder INTEGER NOT NULL DEFAULT 0,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_booknotes_book
    ON BookNotes(BookID, SortOrder);
  CREATE TABLE IF NOT EXISTS BookQuotes (
    BookQuoteID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    Text TEXT NOT NULL,
    PageNumber TEXT NOT NULL DEFAULT '',
    PersonalNote TEXT NOT NULL DEFAULT '',
    SortOrder INTEGER NOT NULL DEFAULT 0,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bookquotes_book
    ON BookQuotes(BookID, SortOrder);
  CREATE TABLE IF NOT EXISTS BookCharacters (
    BookCharacterID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    Name TEXT NOT NULL,
    AlternateName TEXT NOT NULL DEFAULT '',
    Gender TEXT NOT NULL DEFAULT '',
    Age TEXT NOT NULL DEFAULT '',
    Nationality TEXT NOT NULL DEFAULT '',
    Residence TEXT NOT NULL DEFAULT '',
    Occupation TEXT NOT NULL DEFAULT '',
    Role TEXT NOT NULL DEFAULT '',
    Notes TEXT NOT NULL DEFAULT '',
    SortOrder INTEGER NOT NULL DEFAULT 0,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bookcharacters_book
    ON BookCharacters(BookID, SortOrder);
`);

/** One-time: move the legacy JSON cast list in Books.Characters into BookCharacters rows. */
{
  const done = sqlite
    .prepare(`SELECT Value FROM AppMeta WHERE Key = 'book_characters_v1'`)
    .get() as { Value?: string } | undefined;
  if (!done) {
    const rows = sqlite
      .prepare(
        `SELECT BookID, Characters, CreatedBy, ModifiedBy, ModifiedDateTime FROM Books WHERE trim(Characters) != ''`,
      )
      .all() as Array<{
      BookID: string;
      Characters: string;
      CreatedBy: string;
      ModifiedBy: string;
      ModifiedDateTime: string;
    }>;
    const insert = sqlite.prepare(`
      INSERT INTO BookCharacters (
        BookCharacterID, BookID, Name, AlternateName, Gender, Age, Nationality,
        Residence, Occupation, Role, Notes, SortOrder,
        CreatedBy, CreatedDateTime, ModifiedBy, ModifiedDateTime
      ) VALUES (lower(hex(randomblob(16))), ?, ?, '', ?, ?, '', '', '', ?, ?, ?, ?, ?, ?, ?)
    `);
    const roleMap: Record<string, string> = {
      protagonist: "main",
      antagonist: "main",
      narrator: "main",
      mentor: "secondary",
      supporting: "supporting",
    };
    const genderMap: Record<string, string> = {
      female: "female",
      male: "male",
      nonbinary: "other",
    };
    for (const row of rows) {
      let list: Array<Record<string, unknown>> = [];
      try {
        const parsed = JSON.parse(row.Characters) as unknown;
        if (Array.isArray(parsed)) list = parsed as Array<Record<string, unknown>>;
      } catch {
        list = [{ name: row.Characters.trim().slice(0, 120), note: row.Characters.trim() }];
      }
      list.forEach((c, index) => {
        const name = String(c.name ?? "").trim();
        if (!name) return;
        insert.run(
          row.BookID,
          name.slice(0, 120),
          genderMap[String(c.gender ?? "")] ?? "",
          String(c.age ?? "").slice(0, 40),
          roleMap[String(c.role ?? "")] ?? "",
          String(c.note ?? "").slice(0, 2000),
          index,
          row.CreatedBy,
          row.ModifiedDateTime,
          row.ModifiedBy,
          row.ModifiedDateTime,
        );
      });
    }
    sqlite.exec(`UPDATE Books SET Characters = ''`);
    sqlite
      .prepare(
        `INSERT OR REPLACE INTO AppMeta (Key, Value) VALUES ('book_characters_v1', '1')`,
      )
      .run();
  }
}

/** One-time: move legacy single-text notes/quotes into row-based tables (no duplicate data). */
{
  const done = sqlite
    .prepare(`SELECT Value FROM AppMeta WHERE Key = 'book_study_v1'`)
    .get() as { Value?: string } | undefined;
  if (!done) {
    sqlite.exec(`
      INSERT INTO BookNotes (
        BookNoteID, BookID, BookContentEntryID, Title, Body, NoteType, SortOrder,
        CreatedBy, CreatedDateTime, ModifiedBy, ModifiedDateTime
      )
      SELECT lower(hex(randomblob(16))), BookID, NULL, '', ReadingNotes, '', 0,
        CreatedBy, ModifiedDateTime, ModifiedBy, ModifiedDateTime
      FROM Books
      WHERE trim(ReadingNotes) != ''
    `);
    sqlite.exec(`
      INSERT INTO BookQuotes (
        BookQuoteID, BookID, Text, PageNumber, PersonalNote, SortOrder,
        CreatedBy, CreatedDateTime, ModifiedBy, ModifiedDateTime
      )
      SELECT lower(hex(randomblob(16))), BookID, Quotes, '', '', 0,
        CreatedBy, ModifiedDateTime, ModifiedBy, ModifiedDateTime
      FROM Books
      WHERE trim(Quotes) != ''
    `);
    sqlite.exec(`UPDATE Books SET ReadingNotes = '', Quotes = ''`);
    sqlite.exec(`UPDATE ReadingRecords SET Notes = '', Quotes = ''`);
    sqlite
      .prepare(
        `INSERT OR REPLACE INTO AppMeta (Key, Value) VALUES ('book_study_v1', '1')`,
      )
      .run();
  }
}

/** Study dossier: hierarchy, typed elements/notes, page ranges and cross-links on the existing study tables. */
for (const stmt of [
  `ALTER TABLE BookContentEntries ADD COLUMN ParentEntryID TEXT`,
  `ALTER TABLE BookContentEntries ADD COLUMN ChapterNumber TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE BookContentEntries ADD COLUMN PageFrom TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE BookContentEntries ADD COLUMN PageTo TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE BookNotes ADD COLUMN Description TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE BookNotes ADD COLUMN PageFrom TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE BookNotes ADD COLUMN PageTo TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE BookQuotes ADD COLUMN QuoteType TEXT NOT NULL DEFAULT 'quote'`,
  `ALTER TABLE BookQuotes ADD COLUMN Title TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE BookQuotes ADD COLUMN BookContentEntryID TEXT`,
  `ALTER TABLE BookQuotes ADD COLUMN PageTo TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE BookCharacters ADD COLUMN ElementType TEXT NOT NULL DEFAULT 'character'`,
]) {
  try {
    sqlite.exec(stmt);
  } catch {
    /* column exists */
  }
}
sqlite.exec(`
  CREATE INDEX IF NOT EXISTS idx_bookcontententries_parent
    ON BookContentEntries(BookID, ParentEntryID, SortOrder);
  CREATE TABLE IF NOT EXISTS BookStudyLinks (
    BookStudyLinkID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    SourceKind TEXT NOT NULL,
    SourceID TEXT NOT NULL,
    TargetKind TEXT NOT NULL,
    TargetID TEXT NOT NULL,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_bookstudylinks_pair
    ON BookStudyLinks(SourceKind, SourceID, TargetKind, TargetID);
  CREATE INDEX IF NOT EXISTS idx_bookstudylinks_book
    ON BookStudyLinks(BookID);
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS BookPlacements (
    BookPlacementID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    LibraryID TEXT NOT NULL,
    ShelfID TEXT,
    SortOrder INTEGER NOT NULL DEFAULT 0,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  DROP INDEX IF EXISTS idx_bookplacements_book_library;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_bookplacements_book_shelf
    ON BookPlacements(BookID, ShelfID) WHERE ShelfID IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_bookplacements_book_library
    ON BookPlacements(BookID, LibraryID);
  CREATE INDEX IF NOT EXISTS idx_bookplacements_library_shelf
    ON BookPlacements(LibraryID, ShelfID);
  CREATE INDEX IF NOT EXISTS idx_books_purchase_queue
    ON Books(LibraryID, PurchaseQueuePriority);
`);

{
  const cols = sqlite
    .prepare(`PRAGMA table_info(BookPlacements)`)
    .all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "SortOrder")) {
    sqlite.exec(
      `ALTER TABLE BookPlacements ADD COLUMN SortOrder INTEGER NOT NULL DEFAULT 0`,
    );
  }
}

{
  const peopleAlters = [
    `ALTER TABLE People ADD COLUMN PhotoPath TEXT`,
    `ALTER TABLE People ADD COLUMN NameFa TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE People ADD COLUMN NameEn TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE People ADD COLUMN NameOriginal TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE People ADD COLUMN Roles TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE People ADD COLUMN Nationality TEXT NOT NULL DEFAULT 'IR'`,
    `ALTER TABLE People ADD COLUMN BirthYearGregorian INTEGER`,
    `ALTER TABLE People ADD COLUMN BirthYearJalali INTEGER`,
    `ALTER TABLE People ADD COLUMN Residence TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE People ADD COLUMN UserRating REAL`,
  ];
  for (const stmt of peopleAlters) {
    try {
      sqlite.exec(stmt);
    } catch {
      /* column exists */
    }
  }
  sqlite.exec(`
    UPDATE People
    SET NameFa = Name
    WHERE (NameFa IS NULL OR NameFa = '') AND Name IS NOT NULL AND Name != ''
  `);
  sqlite.exec(`
    UPDATE People
    SET Roles = '["' || REPLACE(PersonKind, '"', '') || '"]'
    WHERE (Roles IS NULL OR Roles = '' OR Roles = '[]')
      AND PersonKind IS NOT NULL AND PersonKind != ''
  `);
  try {
    sqlite.exec(`ALTER TABLE Publishers ADD COLUMN PhotoPath TEXT`);
  } catch {
    /* exists */
  }
  try {
    sqlite.exec(`ALTER TABLE Publishers ADD COLUMN UserRating REAL`);
  } catch {
    /* exists */
  }
  try {
    sqlite.exec(`ALTER TABLE Bookstores ADD COLUMN PhotoPath TEXT`);
  } catch {
    /* exists */
  }
  try {
    sqlite.exec(`ALTER TABLE Bookstores ADD COLUMN UserRating REAL`);
  } catch {
    /* exists */
  }
  try {
    sqlite.exec(
      `ALTER TABLE Bookstores ADD COLUMN Address TEXT NOT NULL DEFAULT ''`,
    );
  } catch {
    /* exists */
  }
  try {
    sqlite.exec(
      `ALTER TABLE Bookstores ADD COLUMN IsOnline INTEGER NOT NULL DEFAULT 0`,
    );
  } catch {
    /* exists */
  }
}

/** Backfill placements from legacy Books.ShelfID / LibraryID once. */
{
  const hasRows = sqlite
    .prepare(`SELECT 1 FROM BookPlacements LIMIT 1`)
    .get();
  if (!hasRows) {
    const now = new Date().toISOString();
    const rows = sqlite
      .prepare(
        `SELECT BookID, LibraryID, ShelfID, CreatedBy, ModifiedBy
         FROM Books WHERE IsActive = 1`,
      )
      .all() as Array<{
      BookID: string;
      LibraryID: string;
      ShelfID: string | null;
      CreatedBy: string;
      ModifiedBy: string;
    }>;
    const insert = sqlite.prepare(`
      INSERT OR IGNORE INTO BookPlacements (
        BookPlacementID, BookID, LibraryID, ShelfID,
        CreatedBy, CreatedDateTime, ModifiedBy, ModifiedDateTime
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const row of rows) {
      insert.run(
        randomUUID(),
        row.BookID,
        row.LibraryID,
        row.ShelfID,
        row.CreatedBy || "migrate",
        now,
        row.ModifiedBy || row.CreatedBy || "migrate",
        now,
      );
    }
  }
}

const userAlters = [
  `ALTER TABLE Users ADD COLUMN ReputationScore INTEGER NOT NULL DEFAULT 100`,
  `ALTER TABLE Users ADD COLUMN Role TEXT NOT NULL DEFAULT 'user'`,
  `ALTER TABLE Users ADD COLUMN ThemeKey TEXT NOT NULL DEFAULT 'library'`,
  `ALTER TABLE Users ADD COLUMN FullName TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE Users ADD COLUMN MobileNumber TEXT NOT NULL DEFAULT ''`,
];
try {
  sqlite.exec(`UPDATE Users SET Email = lower(trim(Email)) WHERE Email != lower(trim(Email))`);
  sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON Users(lower(Email))`);
} catch (err) {
  console.error("Users email normalization skipped (case duplicates exist)", err);
}
for (const stmt of userAlters) {
  try {
    sqlite.exec(stmt);
  } catch {
    /* column exists */
  }
}

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS People (
    PersonID TEXT PRIMARY KEY NOT NULL,
    OwnerUserID TEXT NOT NULL,
    Name TEXT NOT NULL,
    PersonKind TEXT NOT NULL DEFAULT 'author',
    Notes TEXT NOT NULL DEFAULT '',
    PhotoPath TEXT,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_people_owner ON People(OwnerUserID);
  CREATE INDEX IF NOT EXISTS idx_people_name ON People(Name);

  CREATE TABLE IF NOT EXISTS Publishers (
    PublisherID TEXT PRIMARY KEY NOT NULL,
    OwnerUserID TEXT NOT NULL,
    Name TEXT NOT NULL,
    Notes TEXT NOT NULL DEFAULT '',
    PhotoPath TEXT,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_publishers_owner ON Publishers(OwnerUserID);

  CREATE TABLE IF NOT EXISTS Bookstores (
    BookstoreID TEXT PRIMARY KEY NOT NULL,
    OwnerUserID TEXT NOT NULL,
    Name TEXT NOT NULL,
    Notes TEXT NOT NULL DEFAULT '',
    PhotoPath TEXT,
    Address TEXT NOT NULL DEFAULT '',
    IsOnline INTEGER NOT NULL DEFAULT 0,
    UserRating REAL,
    IsBuiltin INTEGER NOT NULL DEFAULT 0,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bookstores_owner ON Bookstores(OwnerUserID);
  CREATE INDEX IF NOT EXISTS idx_bookstores_name ON Bookstores(Name);

  CREATE TABLE IF NOT EXISTS BookPeople (
    BookPersonID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    PersonID TEXT NOT NULL,
    Role TEXT NOT NULL DEFAULT 'author',
    SortOrder INTEGER NOT NULL DEFAULT 0,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bookpeople_book ON BookPeople(BookID);
  CREATE INDEX IF NOT EXISTS idx_bookpeople_person ON BookPeople(PersonID);

  CREATE TABLE IF NOT EXISTS BookLists (
    BookListID TEXT PRIMARY KEY NOT NULL,
    LibraryID TEXT NOT NULL,
    Name TEXT NOT NULL,
    ListKind TEXT NOT NULL DEFAULT 'custom',
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_booklists_library ON BookLists(LibraryID);

  CREATE TABLE IF NOT EXISTS BookListItems (
    BookListItemID TEXT PRIMARY KEY NOT NULL,
    BookListID TEXT NOT NULL,
    BookID TEXT NOT NULL,
    Note TEXT NOT NULL DEFAULT '',
    SortOrder INTEGER NOT NULL DEFAULT 0,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_booklistitems_list ON BookListItems(BookListID);

  CREATE TABLE IF NOT EXISTS LendingRequests (
    LendingRequestID TEXT PRIMARY KEY NOT NULL,
    BookID TEXT NOT NULL,
    LibraryID TEXT NOT NULL,
    OwnerUserID TEXT NOT NULL,
    BorrowerUserID TEXT NOT NULL,
    Status TEXT NOT NULL DEFAULT 'requested',
    Message TEXT NOT NULL DEFAULT '',
    OwnerNote TEXT NOT NULL DEFAULT '',
    RequestedAt TEXT NOT NULL,
    DecidedAt TEXT,
    ReturnedAt TEXT,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_lending_owner ON LendingRequests(OwnerUserID, Status);
  CREATE INDEX IF NOT EXISTS idx_lending_borrower ON LendingRequests(BorrowerUserID, Status);
  CREATE INDEX IF NOT EXISTS idx_lending_book ON LendingRequests(BookID);
`);
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS ManualLoans (
    ManualLoanID TEXT PRIMARY KEY NOT NULL,
    OwnerUserID TEXT NOT NULL,
    BookID TEXT NOT NULL,
    Direction TEXT NOT NULL DEFAULT 'out',
    BookTitle TEXT NOT NULL DEFAULT '',
    BookAuthor TEXT NOT NULL DEFAULT '',
    PersonName TEXT NOT NULL,
    PersonContact TEXT NOT NULL DEFAULT '',
    Note TEXT NOT NULL DEFAULT '',
    LentAt TEXT NOT NULL,
    DueAt TEXT,
    ReturnedAt TEXT,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_manual_loans_owner ON ManualLoans(OwnerUserID, ReturnedAt);
  CREATE INDEX IF NOT EXISTS idx_manual_loans_book ON ManualLoans(BookID);
`);
for (const stmt of [
  `ALTER TABLE ManualLoans RENAME COLUMN BorrowerName TO PersonName`,
  `ALTER TABLE ManualLoans RENAME COLUMN BorrowerContact TO PersonContact`,
  `ALTER TABLE ManualLoans ADD COLUMN Direction TEXT NOT NULL DEFAULT 'out'`,
  `ALTER TABLE ManualLoans ADD COLUMN BookTitle TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE ManualLoans ADD COLUMN BookAuthor TEXT NOT NULL DEFAULT ''`,
]) {
  try {
    sqlite.exec(stmt);
  } catch {
    /* already migrated */
  }
}
try {
  sqlite.exec(`ALTER TABLE BookLists ADD COLUMN SortOrder INTEGER NOT NULL DEFAULT 0`);
} catch {
  /* column exists */
}
try {
  sqlite.exec(
    `CREATE INDEX IF NOT EXISTS idx_books_queue ON Books(LibraryID, QueuePriority)`,
  );
} catch {
  /* index/column not ready */
}

try {
  sqlite.exec(
    `ALTER TABLE ShelfSchemes ADD COLUMN GridColumns INTEGER NOT NULL DEFAULT 1`,
  );
} catch {
  /* column exists */
}
try {
  sqlite.exec(
    `ALTER TABLE ShelfSchemes ADD COLUMN GridRows INTEGER NOT NULL DEFAULT 0`,
  );
} catch {
  /* column exists */
}

try {
  sqlite.exec(
    `ALTER TABLE Libraries ADD COLUMN NameModerationStatus TEXT NOT NULL DEFAULT 'ok'`,
  );
} catch {
  /* column exists */
}

function migrateShelvesToSchemes() {
  const table = sqlite
    .prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='Shelves'`,
    )
    .get() as { name: string } | undefined;

  if (!table) {
    sqlite.exec(`
      CREATE TABLE Shelves (
        ShelfID TEXT PRIMARY KEY NOT NULL,
        ShelfSchemeID TEXT NOT NULL,
        Name TEXT NOT NULL,
        SortOrder INTEGER NOT NULL DEFAULT 0,
        IsLocked INTEGER NOT NULL DEFAULT 0,
        IsActive INTEGER NOT NULL DEFAULT 1,
        CreatedBy TEXT NOT NULL,
        CreatedDateTime TEXT NOT NULL,
        ModifiedBy TEXT NOT NULL,
        ModifiedDateTime TEXT NOT NULL
      );
    `);
    return;
  }

  const cols = sqlite.prepare(`PRAGMA table_info(Shelves)`).all() as Array<{
    name: string;
  }>;
  const names = new Set(cols.map((c) => c.name));
  const hasSchemeId = names.has("ShelfSchemeID");
  const hasLibraryId = names.has("LibraryID");

  if (hasSchemeId && !hasLibraryId) {
    return;
  }

  // Legacy Shelves(LibraryID…) → ShelfSchemes + Shelves(ShelfSchemeID…)
  sqlite.exec(`ALTER TABLE Shelves RENAME TO Shelves_Legacy`);
  sqlite.exec(`
    CREATE TABLE Shelves (
      ShelfID TEXT PRIMARY KEY NOT NULL,
      ShelfSchemeID TEXT NOT NULL,
      Name TEXT NOT NULL,
      SortOrder INTEGER NOT NULL DEFAULT 0,
      IsLocked INTEGER NOT NULL DEFAULT 0,
      IsActive INTEGER NOT NULL DEFAULT 1,
      CreatedBy TEXT NOT NULL,
      CreatedDateTime TEXT NOT NULL,
      ModifiedBy TEXT NOT NULL,
      ModifiedDateTime TEXT NOT NULL
    );
  `);

  const libs = sqlite
    .prepare(
      `SELECT LibraryID, OwnerUserID, CreatedBy FROM Libraries WHERE IsActive = 1`,
    )
    .all() as Array<{
    LibraryID: string;
    OwnerUserID: string;
    CreatedBy: string;
  }>;

  const now = new Date().toISOString();
  const insertScheme = sqlite.prepare(`
    INSERT INTO ShelfSchemes (
      ShelfSchemeID, LibraryID, Name, SchemeKind, IsDefault, IsActive,
      CreatedBy, CreatedDateTime, ModifiedBy, ModifiedDateTime
    ) VALUES (?, ?, ?, 'custom', 1, 1, ?, ?, ?, ?)
  `);
  const insertShelf = sqlite.prepare(`
    INSERT INTO Shelves (
      ShelfID, ShelfSchemeID, Name, SortOrder, IsLocked, IsActive,
      CreatedBy, CreatedDateTime, ModifiedBy, ModifiedDateTime
    ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
  `);
  const legacyShelves = sqlite.prepare(`
    SELECT ShelfID, LibraryID, Name, SortOrder, IsActive, CreatedBy, CreatedDateTime, ModifiedBy, ModifiedDateTime
    FROM Shelves_Legacy
  `);

  const schemeByLibrary = new Map<string, string>();
  for (const lib of libs) {
    const schemeId = randomUUID();
    const actor = lib.OwnerUserID || lib.CreatedBy || "migrate";
    insertScheme.run(
      schemeId,
      lib.LibraryID,
      "عمومی",
      actor,
      now,
      actor,
      now,
    );
    schemeByLibrary.set(lib.LibraryID, schemeId);
  }

  for (const row of legacyShelves.all() as Array<{
    ShelfID: string;
    LibraryID: string;
    Name: string;
    SortOrder: number;
    IsActive: number;
    CreatedBy: string;
    CreatedDateTime: string;
    ModifiedBy: string;
    ModifiedDateTime: string;
  }>) {
    let schemeId = schemeByLibrary.get(row.LibraryID);
    if (!schemeId) {
      schemeId = randomUUID();
      insertScheme.run(
        schemeId,
        row.LibraryID,
        "عمومی",
        row.CreatedBy,
        now,
        row.ModifiedBy,
        now,
      );
      schemeByLibrary.set(row.LibraryID, schemeId);
    }
    insertShelf.run(
      row.ShelfID,
      schemeId,
      row.Name,
      row.SortOrder ?? 0,
      row.IsActive ?? 1,
      row.CreatedBy,
      row.CreatedDateTime,
      row.ModifiedBy,
      row.ModifiedDateTime,
    );
  }

  sqlite.exec(`DROP TABLE IF EXISTS Shelves_Legacy`);
}

migrateShelvesToSchemes();

/** Legacy default scheme label was «عمومی» (ambiguous with privacy/public). */
sqlite
  .prepare(`UPDATE ShelfSchemes SET Name = ? WHERE Name = ?`)
  .run("چیدمان اصلی", "عمومی");

/** Heal duplicate IsDefault flags per owner (keep oldest). */
{
  const dups = sqlite
    .prepare(
      `SELECT OwnerUserID FROM Libraries
       WHERE IsActive = 1 AND IsDefault = 1
       GROUP BY OwnerUserID HAVING COUNT(*) > 1`,
    )
    .all() as Array<{ OwnerUserID: string }>;
  for (const { OwnerUserID } of dups) {
    const rows = sqlite
      .prepare(
        `SELECT LibraryID FROM Libraries
         WHERE OwnerUserID = ? AND IsActive = 1 AND IsDefault = 1
         ORDER BY CreatedDateTime ASC`,
      )
      .all(OwnerUserID) as Array<{ LibraryID: string }>;
    for (const extra of rows.slice(1)) {
      sqlite
        .prepare(`UPDATE Libraries SET IsDefault = 0 WHERE LibraryID = ?`)
        .run(extra.LibraryID);
    }
  }
}

/**
 * NOTE: Do NOT auto-promote a personal library over «کتابخانه من».
 * A previous one-shot heal re-ran on every db module load and kept
 * flipping the user's chosen default back (e.g. to «کای ران»).
 * Default is exclusively controlled by setDefaultLibrary / user action.
 */

/** Soft-hide shelves that reuse a layout/scheme title (legacy confusion). */
sqlite.exec(`
  UPDATE Shelves
  SET IsActive = 0
  WHERE IsActive = 1
    AND ShelfID IN (
      SELECT s.ShelfID
      FROM Shelves s
      INNER JOIN ShelfSchemes home ON home.ShelfSchemeID = s.ShelfSchemeID
      INNER JOIN ShelfSchemes peer
        ON peer.LibraryID = home.LibraryID
       AND peer.IsActive = 1
       AND peer.Name = s.Name
    )
`);

/** Soft-hide known mislabeled shelf «چیدمان موضوعی» left as a shelf row. */
sqlite
  .prepare(
    `UPDATE Shelves SET IsActive = 0 WHERE IsActive = 1 AND Name = ?`,
  )
  .run("چیدمان موضوعی");

export const db = drizzle(sqlite, { schema });
export { sqlitePath, sqlite };
