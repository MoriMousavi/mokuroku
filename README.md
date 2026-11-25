# Mokuroku / موکوروکو — v0.1.3

Independent personal library catalog. **Never** connect to other databases or work systems.

**Name:** Mokuroku (目録) — Japanese for catalog / list of sources. Temporary brand via `src/lib/brand.ts` (`APP_NAME`, `APP_LOGO`, …).

## Stack

- Next.js App Router + TypeScript + Tailwind + shadcn-style UI
- Auth.js credentials + invite temporary password (no paid SMS/OTP)
- Drizzle + SQLite (`data/mokuroku.dev.sqlite`)
- Libraries + default shelves; Vazirmatn typography

## Run (Windows)

```powershell
cd <mokuroku-app>
pnpm install
pnpm db:setup
pnpm start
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
