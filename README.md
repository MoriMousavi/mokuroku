# Soroush / سروش — v0.1.0 (Login slice)

Independent personal project. **Never** connect this app to other databases or work systems.

## Stack (this slice)

- Next.js (App Router) + TypeScript + Tailwind + shadcn-style UI
- Auth.js (NextAuth) — credentials email + password
- Drizzle ORM + **SQLite** (`data/soroush.dev.sqlite`) via `better-sqlite3`
- Zod + React Hook Form
- Persian RTL default UI; i18n-ready (`src/lib/i18n`)

## Demo credentials

| Field | Value |
|-------|-------|
| Email | `demo@soroush.local` |
| Password | `Demo1234!` |

## Run on Windows (local)

```powershell
cd F:\Soroush\app
pnpm install
pnpm db:setup
pnpm dev
```

Open: [http://localhost:3000](http://localhost:3000)

You should land on `/login`. After signing in, a protected placeholder home appears. Use **خروج** to log out.

### Scripts

| Script | Purpose |
|--------|---------|
| `pnpm dev` | Next.js dev server |
| `pnpm lint` | ESLint |
| `pnpm db:push` | Apply Drizzle schema to SQLite |
| `pnpm db:seed` | Seed demo user |
| `pnpm db:setup` | push + seed |
| `pnpm build` / `pnpm start` | Production build |

## Environment

Copy `.env.example` → `.env.local` (already provided for local use):

- `AUTH_SECRET` — required for Auth.js
- `AUTH_URL=http://localhost:3000`
- `SQLITE_PATH=./data/soroush.dev.sqlite`

## Switching to Postgres / Neon (later)

This slice intentionally uses SQLite so you can develop **without** Neon.

When ready:

1. Create a **dedicated** Neon (or Supabase) project — do **not** reuse any other DB.
2. Put the connection string in `.env.local` as `DATABASE_URL` (never commit it).
3. Change Drizzle driver from `better-sqlite3` to Postgres (`drizzle-orm/neon-http` or `node-postgres`).
4. Update `drizzle.config.ts` `dialect` to `postgresql`.
5. Re-run migrations / seed against the new DB.

Keep PascalCase columns (`UserID`, `CreatedBy`, `CreatedDateTime`, `ModifiedBy`, `ModifiedDateTime`).

## Scope of this slice

**In:** scaffold, brand tokens, login, logout, protected home, demo seed.

**Out:** register, libraries, books, lending UI.

---

<div dir="rtl">

## راهنمای فارسی

```powershell
cd F:\Soroush\app
pnpm install
pnpm db:setup
pnpm dev
```

سپس در مرورگر بروید به: `http://localhost:3000`

| فیلد | مقدار |
|------|--------|
| ایمیل | `demo@soroush.local` |
| رمز عبور | `Demo1234!` |

این تکه فقط اسکلت معماری و ورود است. ثبت‌نام، کتابخانه و امانت در تکه‌های بعدی می‌آید.

دیتابیس فعلی فایل SQLite محلی است و به هیچ دیتابیس دیگری وصل نمی‌شود. بعداً می‌توان به Neon/Postgres اختصاصی همین پروژه مهاجرت کرد (جزئیات انگلیسی بالا).

</div>
