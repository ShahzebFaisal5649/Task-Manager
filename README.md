# TaskFlow

A Kanban task manager built with Next.js, TypeScript and MongoDB. Drag tasks between columns, watch changes from another tab or device appear on their own, and create tasks by typing a sentence.

![Project board](docs/board.jpg)

## Try it without a database

Choose **Open the demo board** on the sign-in page. The demo is clearly labelled, uses invented tasks and answers every request in the browser from `localStorage`, so it works on a deployment with no database at all. Nothing is sent to a server, and it is not shared between devices.

## What it does

- **Projects and tasks** with priority, due date, tags and a checklist of steps.
- **Drag and drop board** (mouse, touch and keyboard: focus a card, press Space, use the arrows, press Space again). Order is saved.
- **Live updates:** the board listens to a server-sent event stream and reloads when anything changes it.
- **Plain-English tasks:** "Email the venue next Friday, high priority #events" becomes a task with a date, priority and tag. You see a preview before anything is saved.
- **Suggested steps** for a task.
- **Accounts** with hashed passwords and JWT sessions; every record is scoped to its owner.
- **Find and review:** search and filter by priority, tag and date, or switch to a list ordered by due date.
- **Workload view (3D):** one stack per project and column, one slab per task, coloured by priority, with overdue work outlined.
- **Edit projects** and **export a board as CSV** (cells that would run as spreadsheet formulas are neutralised).
- Works on phones and desktops.

| Dashboard | Plain-English preview |
| --- | --- |
| ![Dashboard](docs/dashboard.jpg) | ![Preview of a task read from a sentence](docs/smart-add.jpg) |

<img src="docs/mobile.jpg" alt="Board on a phone" width="260">

## Run it

You need Node.js 20.19 or newer.

```bash
git clone https://github.com/ShahzebFaisal5649/Task-Manager.git
cd Task-Manager/task-manager-mern/frontend
npm install
npm run dev:local
```

Open http://localhost:3000. `dev:local` starts a temporary in-memory MongoDB (downloaded once on first use), so there is nothing else to install. The data disappears when you stop it.

To keep your data, copy `.env.example` to `.env.local`, fill in `MONGODB_URI` and `JWT_SECRET`, and run `npm run dev`.

### Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Signs sign-in tokens. Use a long random value |
| `GEMINI_API_KEY` | no | Lets Gemini read sentences and suggest steps |
| `GEMINI_MODEL` | no | Defaults to `gemini-3.5-flash-lite` |

Without `GEMINI_API_KEY`:

- Sentences are read by a small built-in parser. It understands English dates (`today`, `tomorrow`, weekdays, `in 3 days`, `5 Jan`, `2026-03-20`), `urgent` / `high priority` / `low priority`, `in progress` and `#tags`. Anything it does not recognise stays in the title.
- "Suggest steps" only splits a list you wrote yourself ("book venue, send invites and order food").

With a key, the text you type is sent to Google's Gemini API.

## Check it

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

The tests cover the sentence parser, board reordering, the Gemini fallback (with a fake `fetch`; no real calls) and the API route handlers against an in-memory MongoDB, including that one user cannot reach another's data. CI runs the same four commands.

## How it is put together

```
task-manager-mern/frontend/
  app/          pages and API routes
  components/   board, cards, dialogs, forms
  lib/          models, auth, validation, parser, Gemini client
  tests/        Vitest
```

Live updates work by keeping a version number on each project. Every change raises it; the event stream checks it once a second and closes after 50 seconds so it fits serverless time limits, then the browser reconnects. This also works with several server instances.

## Deploy

On Vercel, set the root directory to `task-manager-mern/frontend`. Without environment variables only the demo works; add the variables above for real accounts. Each open board holds one streaming request that reads the database once a second, which is fine for personal use but worth changing (for example to MongoDB change streams) for many users.

## Known limits

- One owner per project; no sharing with other people.
- No password reset or email verification. Repeated failed sign-ins are slowed, but only per server instance.
- The session token is kept in a cookie readable by JavaScript.
