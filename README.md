# Alibaba Aur 40 Products

Product discovery and Alibaba sourcing panel for Ownair and Seznik.
Next.js (App Router, TypeScript) on Vercel, with a Neon Postgres database and its own email and password sign-in.

The site shows the product list, reports, stages and supplier inquiries, and takes approvals and research requests.
It does not do the research: a Claude scheduled task runs the daily scan and writes the results into the database.

## How it fits together

| Part | Where | Notes |
|---|---|---|
| Screens | `app/`, `components/` | One page; all data comes from the API below |
| API | `app/api/` | Runs as Vercel functions; every route needs a signed-in session |
| Data access and sign-in | `lib/server/` | Server only, never sent to the browser |
| Database | Neon Postgres | Tables are created automatically on first start |
| First load of data | `data/seed.json` | Loaded once, only when the `products` table is empty |

## Deploy on Vercel

1. Push to GitHub; Vercel deploys the `main` branch.
2. In Vercel, open **Storage**, select the Neon database and connect it to this project. That sets `DATABASE_URL`.
3. Set the function region to match the database (Singapore).
4. Redeploy. On the first request the site creates its tables and loads the product list.
5. Add sign-in accounts (below).

If no database is connected, the production site shows "The database is not connected" and serves no data.

## Sign-in accounts

There is no public sign-up. Accounts are rows in `app_users`.

```bash
node scripts/add-user.mjs someone@example.com "a temporary password"
```

This prints one SQL statement. Run it in the Neon SQL editor. The person signs in with the temporary password
and must set their own (at least 10 characters) before they can continue. Running it again for the same email resets the password.

Five wrong passwords lock an account for 15 minutes. Sessions last 30 days; changing a password signs out other devices.
To remove someone: `delete from app_users where email = 'someone@example.com';`

## Run locally

Needs Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

Without `DATABASE_URL`, local development runs on the sample data in memory with no sign-in, and changes are lost on restart.
To work against a real database, copy `.env.example` to `.env.local` and paste the pooled connection string.

## How the lists work

- **Opportunities:** products the daily scan found.
- **My searches:** products typed into "Source a product". They are saved with `research: "running"`; the next scan researches
  them and sets `research: "done"`. Only these can be deleted.
- **Rejected:** kept with the reason so the scan does not suggest them again.
- **Supplier inquiries:** saved messages, with status Draft, Approved or Sent. The site never sends anything to a supplier.

## Data shape

`products`, `inquiries` and `meta` each have `id` (text) and `data` (jsonb). The fields inside `data` are described in
`lib/types.ts` and are the same ones the Claude panel uses, so the daily scan can write here unchanged.

## Not included

- The research and the daily scan (a Claude scheduled task).
- Sending messages to suppliers.
- Roles: every signed-in user can read and change everything.

## Authors
- Ownair Store
- Tejas Yadav
