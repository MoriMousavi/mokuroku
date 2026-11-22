# Soroush / سروش — v0.1.1 (Login polish)

Independent personal project. **Never** connect this app to other databases or work systems.

## Stack (this slice)

- Next.js (App Router) + TypeScript + Tailwind + shadcn-style UI
- Auth.js (NextAuth) — credentials + **invite / temporary password** first access
- Drizzle ORM + **SQLite** (`data/soroush.dev.sqlite`) via `better-sqlite3`
- Zod + React Hook Form
- Persian RTL default UI; i18n-ready (`src/lib/i18n`)

## Auth flow (no paid SMS/OTP)

1. Open `/login` → enter email → **اولین ورود — دریافت رمز موقت**
2. Server issues a temporary password (bcrypt-hashed), rate-limited
3. Local/free path: temp password is printed in the **server console**; in dev it can also appear on the page (`AUTH_DEV_REVEAL_TEMP`)
4. Sign in with email + temp password → forced `/set-password`
5. After setting a personal password, home is unlocked

Paid OTP is **not** required. Later free options (documented, not wired): email magic link (Auth.js), Resend free tier, Nodemailer + SMTP.

## Demo

```powershell
cd F:\Soroush\app
pnpm install
pnpm db:setup
pnpm dev
```

Open: [http://localhost:3000](http://localhost:3000)

`pnpm db:seed` resets `demo@soroush.local` to **must-change-password** and prints a fresh temp password in the terminal.

Or use the UI button **دریافت رمز موقت** with `demo@soroush.local` and read the Next.js terminal.

### Scripts

| Script | Purpose |
|--------|---------|
| `pnpm dev` | Next.js dev server |
| `pnpm lint` | ESLint |
| `pnpm db:push` | Apply Drizzle schema to SQLite |
| `pnpm db:seed` | Seed/reset demo invite user |
| `pnpm db:setup` | push + seed |
| `pnpm build` / `pnpm start` | Production build |

## Environment

See `.env.example`. Local uses `.env.local`:

- `AUTH_SECRET`, `AUTH_URL`, `SQLITE_PATH`
- `AUTH_DEV_REVEAL_TEMP=true` — show temp password in invite API/UI (default on outside production)

## Switching to Postgres / Neon (later)

Same as v0.1.0: dedicated Neon project only; switch Drizzle dialect; never other DBs.

## Scope

**In:** scaffold, brand UI polish, invite temp-password, set-password, logout, protected home.

**Out:** register UI, libraries, books, lending, paid OTP/SMS.

---

<div dir="rtl">

## راهنمای فارسی

```powershell
cd F:\Soroush\app
pnpm install
pnpm db:setup
pnpm dev
```

آدرس: `http://localhost:3000`

1. ایمیل `demo@soroush.local` را وارد کنید.
2. روی «اولین ورود — دریافت رمز موقت» بزنید.
3. رمز موقت را از کنسول سرور (یا باکس توسعه روی صفحه) بردارید و وارد شوید.
4. رمز شخصی خود را در `/set-password` تنظیم کنید.

بدون SMS پولی؛ فقط ایمیل + مسیر محلی رایگان.

</div>
