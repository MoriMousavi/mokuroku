# Mokuroku / موکوروکو — v0.1.2

Independent personal library catalog. **Never** connect to other databases or work systems.

**Name:** Mokuroku (目録) — Japanese for catalog / list of sources. Temporary brand via `src/lib/brand.ts` (`APP_NAME`, `APP_LOGO`, …).

## Stack

- Next.js App Router + TypeScript + Tailwind + shadcn-style UI
- Auth.js credentials + invite temporary password (no paid SMS/OTP)
- Drizzle + SQLite (`data/soroush.dev.sqlite`)
- Default library home + hamburger drawer

## Run (Windows)

```powershell
cd F:\Soroush\app
pnpm install
pnpm db:setup
pnpm dev
```

Open: [http://localhost:3000](http://localhost:3000)

### Demo

| Field | Value |
|-------|-------|
| Email | `demo@mokuroku.local` |
| Temp password | From `pnpm db:seed` console, or UI **دریافت رمز موقت** |

Flow: invite temp password → set personal password → home shows **کتابخانه من** → hamburger menu lists libraries.

## Scope

**In:** brand/logo, login polish, invite auth, default library home, drawer nav.  
**Out:** register UI, books CRUD, lending, paid OTP.
