# Deployment

## First time

1. Create the database. Any Postgres 14 or newer works.
   - **Supabase** (alternative): create a project in Frankfurt (`eu-central-1`) and run `db/supabase-setup.sql` with a strong password. Set `DATABASE_URL` to the transaction pooler (port 6543) and `DATABASE_URL_UNPOOLED` to the session pooler (port 5432), both with the user `sitta_app.<project ref>`.
   - **Neon** (in use since 25 December 2026): project `sittagames`, Frankfurt, database `sitta`, branch `production`. `DATABASE_URL` is the pooled address and `DATABASE_URL_UNPOOLED` the direct one, both with `sslmode=verify-full`, set for production only.
2. Check the variables below, then redeploy. The build applies the database migrations.
3. Open `/api/health`. It should say `{"ok":true}`.
4. Create your own account, open `/admin` and enter `ADMIN_SETUP_KEY`. This works once.

## Environment variables

| Name | Needed | Purpose |
| --- | --- | --- |
| DATABASE_URL | yes | Pooled Postgres connection |
| DATABASE_URL_UNPOOLED | no | Direct connection, preferred for migrations |
| APP_SECRET | yes | Hashes network addresses. Changing it only resets network matching |
| ADMIN_SETUP_KEY | first run | Claims the first admin account. Remove it afterwards |
| CRON_SECRET | yes | Protects `/api/cron` |
| NEXT_PUBLIC_SITE_URL | with a custom domain | Used in link previews |

## Moving to sittagames.com

Add the domain in Vercel under Domains, set `NEXT_PUBLIC_SITE_URL=https://sittagames.com` and redeploy. Players will need to log in again on the new address.

## Notes

- Functions run in Frankfurt (`vercel.json`). Keep the database in the same region.
- Preview builds skip migrations. Give previews their own database before relying on them.
- Vercel's free Hobby plan is for personal, non-commercial use. Move to a paid plan, or another host, before earning from Sitta.
- Saturday Cup starts when any player is online after the start time. The daily cron at 17:00 UTC is a backstop and may be up to an hour late on the free plan.

## Run locally

Copy `.env.example` to `.env.local`, then export the variables and run `npm install`, `npm run migrate` and `npm run dev`.

## Backups

Money, Settings, Download backup gives one compressed JSON file of every table except sessions, rate limits and football inputs. It holds personal data and password hashes, so store it encrypted. Neon's own restore window is the first choice for recovery. This file is for when that is gone.
