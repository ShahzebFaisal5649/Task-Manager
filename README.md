# TaskFlow

Team task boards built with Next.js, TypeScript and Postgres: projects with their own people and roles, drag and drop, deadlines, comments, notifications and plain-English task entry.

![Home](docs/dashboard.jpg)

## What it does

- **Accounts** with scrypt-hashed passwords and server-side sessions in an HttpOnly cookie.
- **Projects and teams.** Invite people with a private link (no email is sent) as admin, member or viewer. Owners can hand over, archive or delete a project.
- **Tasks** with priority, due date, assignee, tags, a checklist of steps, comments and a history.
- **Board** with four stages (mouse, touch and keyboard: focus a card, press Space, use the arrows, press Space again). Open boards pick up other people's changes within a few seconds.
- **Plain-English entry:** "Email the venue next Friday, high priority #events" becomes a task with a date, priority and tag, previewed before it is saved.
- **One design throughout**: paper, pine and wood, a bottom bar on phones, light and dark themes. The 3D views are lit like a real tabletop and draw only while something moves.
- **My tasks, Calendar, Insights, Notifications**, a command palette (Ctrl+K), light and dark themes, CSV and JSON export.
- **Five 3D views** (three.js, loaded only when shown): the live board on the home page; a workload stack on the dashboard; a **3D view** tab on each project, with every column as a stack of cards coloured by priority or deadline that fly across when a task moves; who is due what over the coming weeks on Insights; and a six-week landscape of deadlines on the calendar. Each has a list or table for browsers without WebGL, and motion is switched off for people who ask for less of it.

| Board | Calendar |
| --- | --- |
| ![Board](docs/board.jpg) | ![Calendar](docs/calendar.jpg) |

<img src="docs/mobile.jpg" alt="Board on a phone" width="260">

## Run it

Node.js 20.19 or newer.

```bash
git clone https://github.com/ShahzebFaisal5649/Task-Manager.git
cd Task-Manager/task-manager-mern/frontend
npm install
npm run dev:local
```

Open http://localhost:3000. `dev:local` uses an embedded Postgres (PGlite) stored in `.data/`, so there is nothing else to install.

### Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | when deployed | Postgres connection string. Tables are created on first use in the `taskflow` schema |
| `GEMINI_API_KEY` | no | Lets Gemini read sentences and suggest steps |
| `GEMINI_MODEL` | no | Defaults to `gemini-3.5-flash-lite` |

Without `GEMINI_API_KEY`, sentences are read by a built-in parser (English dates, priority words, `in progress`, `#tags`) and "Suggest steps" splits a list you wrote yourself. With a key, the text you type is sent to Google's Gemini API.

## Check it

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

The API tests run the real request handler against PGlite: accounts, rate limits, cross-account access, every role, invites and account deletion. CI runs the same four commands.

## How it is put together

```
task-manager-mern/frontend/
  app/          pages; app/api/[...path] hands every API call to server/
  server/       database, schema, sessions, routes
  components/   board, dialogs, shell
  three/        the 3D views
  lib/          types, validation, parser, Gemini client
  tests/        Vitest
```

## Deploy

On Vercel, set the root directory to `task-manager-mern/frontend` and add `DATABASE_URL`. Without it the site loads but sign-up and sign-in answer with a clear "database is not set" error.

## Known limits

- No email: invite links are passed on by hand, addresses are not verified and there is no password reset.
- Open boards check for changes every four seconds rather than holding a live connection.
- Data from the earlier MongoDB version is not migrated.
