# Alibaba Products


Product discovery and Alibaba sourcing panel for Ownair and Seznik, built with Next.js (App Router, TypeScript).
This is the website front end. It shows the product list, reports, stages and supplier inquiries.
It does not do the research itself: the daily scan writes the data, and this site displays it.

## Run it

Needs Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

For a production build: `npm run build` then `npm start`.

## Where the data comes from

The site has two data sources and picks one automatically.

| Mode | When | What happens |
|---|---|---|
| Sample data | No Supabase settings | Loads `data/seed.json` (the panel's products as of 31 Dec 2026). Changes are saved in the browser only. |
| Supabase | Both settings below are filled in | Reads and writes your Supabase project, behind an email and password sign-in. |

To connect Supabase:

1. Run `supabase/schema.sql` in the Supabase SQL editor. It creates `products`, `inquiries` and `meta`.
2. In Supabase, turn off public sign-ups and add your users by hand.
3. Copy `.env.example` to `.env.local` and fill in the project URL and anon key.
4. Restart the site.

The Supabase mode was written but has not been tested against a real project yet.

Each table keeps the whole record in a `data` JSON column, in the same shape the Claude panel uses,
so the daily scan can write the same fields to either place.

## Deploy to Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, import the repository. No build settings need changing.
3. Add the two `NEXT_PUBLIC_SUPABASE_...` values under Environment Variables.

Do not deploy with the sample data on a public address: `data/seed.json` holds your sourcing research
and supplier prices, and sample mode has no sign-in. Connect Supabase first, or delete the seed file.

## How requests work

"Request research" saves the product with `research: "running"`. Nothing is researched by the site.
The daily scan picks up these rows on its next run, fills in the report and sets `research: "done"`.

## Not included

- The research itself and the daily scan (they run as a Claude scheduled task).
- Sending messages to suppliers. Approving a factory only saves an inquiry.
- Roles. Every signed-in user can read and change everything.

## Layout

```
app/            page shell and styles (globals.css)
components/     Panel (main screen), ProductList, Drawer (report and inquiry form), Login, ui
lib/            types, constants (stages, scoring weights), store (data sources)
data/seed.json  sample data
supabase/       schema.sql
```
