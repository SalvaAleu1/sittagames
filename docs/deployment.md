# Deployment

## First time

1. In Vercel, open the project, then Storage, and create a **Neon** Postgres database in **Frankfurt**. Connect it to this project. This sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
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
