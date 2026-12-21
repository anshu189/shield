<p align="center">
  <img src="src/app/icon.png" alt="Shield logo" width="88" height="88" />
</p>

<h1 align="center">Shield</h1>

<p align="center"><strong>Plan, Capture, Analyze.</strong><br />
A daily pre-trade checklist for discretionary traders: plan the day, log the read, review the pattern.</p>

---

## What it is

Shield is a small web app you open before every trading session. It walks you through a fixed seven-step checklist, gives a clear call for the day (Long, Short or No trade) once the checks are in, and keeps every logged day so you can see over time which step you skip most.

It runs in two modes:

| Mode | When | Where your data lives |
|---|---|---|
| **Local** | No Supabase keys set | This browser only (localStorage). No login. |
| **Cloud** | Supabase keys set | Your own Supabase project, behind email or username sign-in. Each account can only read its own rows. |

## Features

**Dashboard**
- Seven-step checklist. Tap anywhere on a row to tick it.
- Live call for the day, with a strip showing which checks are done.
- Today's read: pair, weekly bias, previous day close, session profile, ADR used, setup notes.
- Save or update the day's log, with a toast confirming it.
- Move between days with the arrows, or jump to a date from the calendar.
- "What happened" review after the session, shown against the call as matched or against your read.
- Chart images per day: paste with Cmd/Ctrl + V, drag and drop, or pick files. Each image is shrunk and converted to WebP before it is saved.

**Overview**
- Totals: days logged, full-checklist days, long days, short days.
- Heatmap of checks ticked per day.
- Session profile split and the last 30 logged days.
- "Which step was missing" chart.

**Settings**
- Change username (once every 15 days, enforced in the database) and email.
- Change password, or get a reset link by email.
- Preferences: default pair and heatmap week start.
- Export every logged day as JSON.
- Sign out on this device or everywhere. Delete account.

**App**
- Collapsible sidebar that opens on hover when collapsed. Bottom tab bar on phones.
- Edits sync to Supabase in the background and are cached locally, so the app keeps working through short connection drops.

## Tech stack

| Area | Tools |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4, Cal Sans and Figtree |
| Components | [beUI](https://beui.dev) (controls, toasts, bar chart), [Arc](https://uiarc.dev) (heatmap, donut, bar charts), [Lucide](https://lucide.dev) icons |
| Backend | [Supabase](https://supabase.com): Postgres with row-level security, email + password auth |
| Hosting | [Vercel](https://vercel.com) |

## Run it locally

**You need:** Node.js 20.9 or newer, and npm.

```bash
git clone https://github.com/anshu189/shield.git
```

```bash
cd shield
```

```bash
npm install
```

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With no keys set, the app starts in **local mode**: no login, data stays in your browser. That is enough to try everything except accounts.

## Connect Supabase (optional, free plan)

1. **Create a project** at [supabase.com](https://supabase.com). The free plan needs no card.
2. **Create the tables.** Open **SQL Editor → New query**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and press **Run**. It creates the tables and the private `charts` image bucket, each locked to its owner. The file is safe to run again after updates.
3. **Email settings.** In **Authentication → Sign In / Providers → Email**, turn **Confirm email** off if you want accounts to work straight after sign-up.
4. **Redirect URLs.** In **Authentication → URL Configuration**, add `http://localhost:3000` (and your live address once deployed). Password-reset and email-change links only return to addresses on this list.
5. **Keys.** Copy the example env file:

   ```bash
   cp .env.example .env.local
   ```

   Then fill in the two values:

   | Variable | Where to find it |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → Data API (e.g. `https://abcd1234.supabase.co`) |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys (starts with `sb_publishable_`) |

6. **Restart** `npm run dev` and choose **First time? Create an account**. You can sign in later with either your email or your username. Days saved in local mode move up to the account on the first sign-in.
7. **Keep it private (optional).** If the app is only for you, turn off **Allow new users to sign up** under **Authentication → Sign In / Providers** once your account exists.

> **Free plan notes.** The database limit is 500 MB; years of daily logs use well under 1 MB. A project with no activity for 7 days is paused and can be restored for free from the dashboard. The built-in email sender allows only a few emails per hour. Storage is 1 GB; an optimized chart is usually 50 to 300 KB.

## Deploy to Vercel

1. Push the repo to GitHub and import it at [vercel.com/new](https://vercel.com/new).
2. Under **Settings → Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Deploy.
4. In Supabase **Authentication → URL Configuration**, set **Site URL** to your Vercel address and add it under **Redirect URLs**.

Without the two variables, the deployed site runs in local mode.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server on port 3000 (`npm run dev -- --port 3217` for another port) |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Project structure

```text
src/
├─ app/
│  ├─ (app)/            Dashboard (page.tsx), overview/ and settings/ routes
│  ├─ layout.tsx        fonts, metadata
│  └─ globals.css       design tokens and all app styles
├─ components/
│  ├─ am/               app views: sidebar, sign-in, today, overview, settings, day picker
│  ├─ arc/              Arc chart components
│  └─ charts/, motion/  beUI components
└─ lib/
   ├─ am.ts             checklist steps, trading-day logic, stats
   ├─ store.tsx         day data: local cache + Supabase sync
   └─ supabase.ts       Supabase client (off when no keys)
supabase/
└─ schema.sql           tables, row-level security, username and account functions
```

## Data and privacy

- Your logs live in your own Supabase project, or in your browser in local mode. Nothing is sent anywhere else.
- Row-level security means each signed-in user can only read and change their own days, profile and preferences.
- **Delete account** removes the account, the username and every logged day.
