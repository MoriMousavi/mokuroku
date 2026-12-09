# Mokuroku / موکوروکو — v0.1.3

Independent personal library catalog. **Never** connect to other databases or work systems.

**Name:** Mokuroku (目録) — Japanese for catalog / list of sources. Temporary brand via `src/lib/brand.ts` (`APP_NAME`, `APP_LOGO`, …).

## Stack

- Next.js App Router + TypeScript + Tailwind + shadcn-style UI
- Auth.js credentials + invite temporary password (no paid SMS/OTP)
- Drizzle + PostgreSQL: prefer `MOKUROKU_DATABASE_URL` (your Neon/Supabase); optional `DATABASE_URL`; embedded Postgres (PGlite, `data/pglite`) locally when neither is set
- Libraries + default shelves; Vazirmatn typography

## Run (Windows)

```powershell
cd <mokuroku-app>
pnpm install
pnpm db:seed
pnpm build && pnpm start
```


Open: [http://localhost:3000](http://localhost:3000)

### Demo

| Field | Value |
|-------|-------|
| Email | `demo@mokuroku.local` |
| Temp password | From `pnpm db:seed` console, or UI **دریافت رمز موقت** |

Flow: invite → set password → home **کتابخانه من** → drawer **افزودن کتابخانه**.

Name moderation: local FA/EN denylist now; real AI check later (documented in UI hint).

## Scope

**In:** brand, login, libraries create/list/open, default shelf, drawer.  
**Out:** register UI, books CRUD, lending, paid OTP, shelf-lock UI.

## Hosting (Cursor)

- Production DB should be yours (Neon recommended). Bind `MOKUROKU_DATABASE_URL` in app secrets; tables are created automatically on first request.
- Hosted runtimes never use the embedded local database: without `MOKUROKU_DATABASE_URL` requests fail with `database_not_configured` instead of silently writing to local disk. `cursor-app.json` intentionally declares no managed database because the owner brings Neon.
- Rate limits are stored in the database (`RateLimits`) and fail closed if the store is unreachable.
- Person, publisher and bookstore photos are readable by an admin, the record's creator, or a user who has that record on a book in their own library. Book covers and photos are stored in the database and served only through `/api/covers` (session + ACL); legacy `data/covers` files are not shipped. Each account can store at most 100 MB of uploads.
- Secrets (names only, values set in the Cursor UI): AUTH_SECRET, BOOTSTRAP_USER_EMAIL, BOOTSTRAP_USER_PASSWORD, MOKUROKU_DATABASE_URL, optional OPENAI_API_KEY, GOOGLE_BOOKS_API_KEY.
- Self-service register / invite / forgot-password are always off on hosted Postgres and in production. First account comes from BOOTSTRAP_* secrets.
- Move local data with `pnpm db:import-sqlite` (legacy SQLite file and covers into the active database).
