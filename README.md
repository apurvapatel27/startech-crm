# StarTech CRM

Lead management CRM for StarTech Career: a ranked call queue, a sales pipeline, Zoom Phone calling and two-way Google Sheets sync.

Live site: https://startech-crm.vercel.app

## Screenshots

All screenshots use sample data with fictional people. No real leads are shown.

| | Light | Dark |
|---|---|---|
| **Dashboard** | ![Dashboard, light theme](docs/screenshots/dashboard-light.png) | ![Dashboard, dark theme](docs/screenshots/dashboard-dark.png) |
| **Today's calls** | ![Today's calls, light theme](docs/screenshots/calls-light.png) | ![Today's calls, dark theme](docs/screenshots/calls-dark.png) |
| **Pipeline** | ![Pipeline, light theme](docs/screenshots/pipeline-light.png) | ![Pipeline, dark theme](docs/screenshots/pipeline-dark.png) |
| **Lead details** | ![Lead details, light theme](docs/screenshots/lead-drawer-light.png) | ![Lead details, dark theme](docs/screenshots/lead-drawer-dark.png) |
| **Login** | ![Login, light theme](docs/screenshots/login-light.png) | ![Login, dark theme](docs/screenshots/login-dark.png) |

## Features

- **Role-based login.** Four roles: Admin, Sales Manager, Career Advisor and Lead Specialist. Each person picks their role on the login page, sees only the screens their role allows, and the database enforces the same rules with Row Level Security.
- **Ranked call queue.** "Today's calls" puts each advisor's leads in order: warm leads whose follow-up time has come, then new leads, then retries. Outcomes are logged with one click, and the next follow-up is scheduled from the outcome.
- **Pipeline board.** Drag leads between stages, from New to Enrolled, for one advisor or the whole team.
- **Lead import with duplicate checks.** Upload CSV or Excel files, map the columns, and the CRM skips rows that repeat inside the file or match an existing lead by phone, email or LinkedIn profile. Each import can be undone.
- **Google Sheets two-way sync.** Connect a sheet once. Every 10 minutes the CRM adds new rows as leads and writes the CRM ID, stage, last outcome, owner and next follow-up back into the sheet.
- **Zoom Phone calling and call logging.** Advisors call from inside the CRM through Zoom Phone Smart Embed. Calls made in Zoom are logged against the matching lead through webhooks, with recording links.
- **Reports.** Calls per day and per person, how many people were reached, the stage funnel, call outcomes and vendor quality.
- **Profiles.** Each person sets their display name, phone number, photo and cover image, and changes their password from the user menu.
- **Light and dark themes.** Each person's choice is saved to their profile.

## Tech stack

| Area | Tools |
|---|---|
| App | Next.js (App Router, server actions), TypeScript |
| UI | Tailwind CSS, shadcn/ui, Framer Motion |
| Data and auth | Supabase: Postgres, Auth, Row Level Security, Storage |
| Hosting | Vercel |
| Integrations | Zoom Phone Smart Embed and Zoom API, Google Sheets API |
| Testing | Playwright (end to end), Node test runner (database policies) |

## Design and inspiration

- **Themes:** [Claude Amber](https://21st.dev/@serafimcloud/themes/claude-amber) (light) and [OSV](https://21st.dev/@mmwork2040/themes/osv-1791294397195) (dark), both from 21st.dev.
- **Components:** the split-screen login is adapted from a 21st.dev component and rebuilt with the CRM's own components. The rest of the interface is built on shadcn/ui.
- **Layout:** dashboard, board, table and form layouts follow the MaterialPro React admin template as a reference. No MaterialPro code, images or copy are used.
- **Design references:** sites featured on Awwwards.
- **Motion and type:** sidebar motion, heading weights and button and card accents are based on the Flip7 design system.
- **Brand:** logo, colours and imagery from StarTech Career (startechcareer.com).

The full design system, with tokens and per-screen notes, is in [DESIGN.md](DESIGN.md).

## Architecture

```
Browser ──> Next.js on Vercel ──> Supabase (Postgres + Auth + Storage)
   │             │    ▲                      │
   │             │    └── /api/sheets/sync <─┘  every 10 minutes (pg_cron + pg_net)
   │             ├──> Google Sheets API         read new rows, write CRM columns back
   │             └──> Zoom API                   users and recordings
   └──> Zoom Phone Smart Embed (iframe)         calls placed from the browser
Zoom webhooks ──> /api/zoom/webhook              calls made outside the CRM
```

- **Pages and actions** live in `src/app`. Screens are server components; changes go through server actions that check the role and return readable errors.
- **Access control** is defined once in `src/lib/roles.ts` for the interface, and enforced again in Postgres with Row Level Security (`supabase/migrations/*_security.sql`), so a user can never read data their role does not allow, whatever the interface shows.
- **Business logic** that must be consistent, such as logging a call, ranking the queue, assigning leads and importing, runs as SQL functions in `supabase/migrations`.
- **Integrations** are in `src/lib/sheets` (Google Sheets planner and sync) and `src/lib/zoom`.

## Roles

| Role | What they can do |
|---|---|
| Admin | Everything, including users, integrations, the activity log and deleting leads. |
| Sales Manager | All leads, assigning, imports, reports, export and vendors. |
| Career Advisor | Calls and edits only the leads assigned to them. Sees their own queue, pipeline and reports. |
| Lead Specialist | Imports leads and sees vendor quality. Read-only on their own imports. |

## Getting started

You need Node.js 20 or later and a Supabase project.

```bash
git clone https://github.com/apurvapatel27/startech-crm.git
cd startech-crm
npm install
cp .env.example .env.local    # then fill in the values
node --env-file=.env.local scripts/db-migrate.mjs
npm run db:seed-admin         # creates the first Admin from ADMIN_EMAIL and ADMIN_PASSWORD
npm run dev
```

Open http://localhost:3000 and sign in as the Admin. Google Sheets and Zoom are optional; their variables are described in `.env.example`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server. |
| `npm run build` | Builds for production. |
| `npm run start` | Serves the production build. |
| `npm run lint` | Runs ESLint. |
| `npm run check:contrast` | Checks that theme text colours meet a 4.5:1 contrast ratio. |
| `npm run db:migrate` | Applies new database migrations. |
| `npm run db:seed-admin` | Creates the first Admin account. |
| `npm run test:db` | Tests the Row Level Security policies against a local Postgres. |
| `npm run test:e2e` | Runs the Playwright end-to-end tests against `E2E_BASE_URL`. |

README screenshots are regenerated against staging with `README_SHOTS=1 E2E_BASE_URL=<staging URL> npx playwright test readme`. The test adds sample leads and removes them when it finishes.

## Deployment

The app runs on Vercel with two Supabase projects, one for production and one for staging.

- **Push to `main`:** Vercel builds and deploys the live site at https://startech-crm.vercel.app with the production database.
- **Push to any other branch:** Vercel builds a preview deployment with its own link, connected to the staging database.
- **Database migrations** are not run by Vercel. Apply them to staging first, then production, before pushing code that needs them (`npm run db:migrate`, or `node scripts/provision.mjs staging|production`, which also sets environment variables and the sheet sync schedule).

Secrets live only in Vercel environment variables and in local, git-ignored env files. Never commit them.

## License

Private, all rights reserved, StarTech Career LLC.
