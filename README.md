# Shield

Plan, Capture, Analyze. Daily AM checklist, notes and overview.

```bash
npm run dev -- --port 3217
```

Without Supabase keys the app runs in **local mode**: no login, data stays in this browser.

## Connect Supabase (free plan)

1. Sign up at supabase.com (Free plan, no card) and create a project named `shield`.
   Pick the region closest to you. Keep the database password somewhere safe; the app does not need it.
2. **SQL Editor → New query**: paste all of `supabase/schema.sql`, press **Run**.
   This makes the `days` table; each account can only read and change its own rows.
3. **Authentication → Sign In / Providers → Email**: turn **Confirm email** off, save.
4. Copy two values:
   - **Project URL**: Project Settings → Data API (looks like `https://abcd1234.supabase.co`)
   - **Publishable key**: Project Settings → API Keys (starts with `sb_publishable_`)
5. In this folder: `cp .env.example .env.local`, paste both values into `.env.local`, restart `npm run dev`.
6. Open the app → **First time? Create an account** → username, email and password (8+ characters).
   Sign in later with either the email or the username.
   Days kept in this browser move up to the account on the first sign-in.
7. Back in Supabase, **Authentication → Sign In / Providers**: turn **Allow new users to sign up** off,
   so nobody else can make an account on your app.

Free plan notes: 500 MB database (years of daily logs use well under 1 MB).
A project with no activity for 7 days is paused; restore it for free from the dashboard.

## Deploy on Vercel (Hobby plan, free)

Import the folder as a project and add the same two variables
(`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) under Settings → Environment Variables.
