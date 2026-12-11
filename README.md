# Wedding Week Invites

Mobile-first web app for multi-function wedding weeks: per-function guest invites with split household seats, bride/groom side quotas, WhatsApp invites via the Business API, and a guest RSVP portal.

- `SPEC.md` — the v1 spec (start here)
- `prototype/index.html` — clickable MVP prototype (browser-only storage), the reference for expected behaviour
- `app/`, `src/`: the v1 app (Next.js App Router, Postgres with row-level security)

## Run it locally

Needs Node 20+. No database server is needed: without `DATABASE_URL` the app uses an embedded Postgres (PGlite) stored in `.data/`.

```
npm install
npm run dev
```

Open http://localhost:3000 and log in with any SA number. With `MESSENGER=fake` (the default) nothing is sent: the login code is shown on screen and invites land in http://localhost:3000/dev/outbox, where you can open each guest's RSVP link.

```
npm test          # wedding core, messenger and queue, and RLS tests (PGlite)
npm run typecheck
npm run build
```

## Code map

- `src/core/`: the wedding rules as pure functions (seats and quotas, duplicates, visibility, message composition, RSVP rules, change impact, CSV). No I/O.
- `src/messenger/`: the `Messenger` interface, the WhatsApp Cloud API implementation, a fake, and the send queue (daily unique-recipient limit, retries).
- `src/server/`: database access (`db.ts` runs every host or guest request as `app_user` with RLS), login codes and sessions, server actions.
- `supabase/migrations/`: schema, triggers and RLS policies. Applied automatically on first database access.
- `app/`: pages. `/w/[id]/…` is the host app, `/r/[token]` the guest RSVP page, `/operator` the pilot overview.

## Deploy (Vercel + Supabase)

1. Create a Supabase project. Copy its Postgres connection string (the "Transaction" pooler URL works) into `DATABASE_URL`. Migrations run on the first request; the database user must be allowed to create a role (the default `postgres` user is).
2. Create the Vercel project from this folder and set the environment variables from `.env.example`:
   - `APP_URL`: your public URL, used in RSVP links.
   - `AUTH_SECRET`: a long random string (for example `openssl rand -base64 32`).
   - `OPERATOR_PHONES`: comma-separated numbers that may open `/operator`.
   - `CRON_SECRET`: a random string. Vercel Cron sends it to `/api/cron/send-queue` (daily, see `vercel.json`) to send messages held back by the WhatsApp limit.
   - `MESSENGER=whatsapp` plus the `WHATSAPP_*` values below.
3. WhatsApp (Meta Cloud API):
   - In Meta Business Manager, add a WhatsApp number and create a permanent system-user token: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.
   - Submit the message templates listed on `/operator` (names, bodies and examples are shown there; `login_code` is an Authentication template with a copy-code button). Sends fail until they are approved.
   - Point the webhook at `https://<your app>/api/webhooks/whatsapp`, with your own `WHATSAPP_VERIFY_TOKEN`, subscribe to `messages`, and set `WHATSAPP_APP_SECRET` so delivery updates are signature-checked.
   - `MESSAGING_LIMIT` is your number's current tier of unique recipients per 24 hours (250 for a new number).
