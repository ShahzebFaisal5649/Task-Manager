# TaskFlow

Team task boards built with Next.js, TypeScript and Postgres: projects with their own people and roles, a drag and drop board, deadlines, comments, notifications, plain-English task entry and 3D views of the work.

Live: https://taskflow-board-five.vercel.app

Full documentation (features, architecture, data model, API): [docs/TaskFlow-Documentation.pdf](docs/TaskFlow-Documentation.pdf)

![Home page](docs/home.jpg)

## Features

- **Accounts:** sign up with name, email and password; change the password (which signs out your other devices), make a one-time recovery code for a forgotten password, sign out other devices, download your data as JSON, delete the account.
- **Projects:** each has its own team, board, activity feed and settings. A project can be archived, restored or deleted.
- **Tasks:** title, description, stage (To do, In progress, In review, Done), priority, due date, assignee, tags, a checklist of steps, comments and a history.
- **Board:** drag and drop with mouse, touch or keyboard (focus a card, press Space, use the arrows, press Space again; Enter opens it). Search and filter by person, priority, tag and due date. An open board picks up other people's changes within a few seconds.
- **Plain-English entry:** "Email the venue next Friday, high priority #events" becomes a task with a date, priority and tag, previewed before it is saved.
- **Home, My tasks, Calendar, Insights, Notifications**, a search and command palette (Ctrl K), light and dark themes, a phone layout with a bottom bar.
- **3D views** (three.js, loaded only when shown): a board on the home page, a workload stack on the dashboard, a stack of cards per column on each project, who is due what on Insights and six weeks of deadlines on the calendar. Browsers without WebGL get a message and the same information as a list or table. Motion is reduced for people who ask for less of it.
- **CSV in and out:** export a board with its assignees, or import up to 200 tasks from a spreadsheet. A bad row is named and nothing is added.
- **Status report:** per project, what is overdue, due this week, waiting for review and finished in the last 7 days, and open tasks per person. Print it or save it as a PDF.
- **Calendar file:** your open tasks with due dates as all-day entries (.ics).
- **Data export:** your profile, projects, tasks, activity, comments and notifications as JSON.
- **Example data:** an empty workspace can be filled with three example projects in one click.

## Roles

Roles are per project and checked on the server for every request.

| | Owner | Admin | Member | Viewer |
| --- | --- | --- | --- | --- |
| Read the project and its tasks | yes | yes | yes | yes |
| Comment | yes | yes | yes | yes |
| Create, edit, move and delete tasks | yes | yes | yes | |
| Edit or archive the project | yes | yes | | |
| Invite, remove and change the role of people | yes | yes | | |
| Give or take the owner role | yes | | | |
| Delete the project | yes | | | |

Anyone can leave a project, but a project always keeps at least one owner. Authors can delete their own comments; owners and admins can delete any comment. People outside a project get "not found" for it.

## Screenshots

Made-up example data.

| Dashboard | Board |
| --- | --- |
| ![Dashboard](docs/dashboard.jpg) | ![Board](docs/board.jpg) |

| 3D view of a project | Insights |
| --- | --- |
| ![3D view](docs/stacks.jpg) | ![Insights](docs/insights.jpg) |

| Calendar | Task |
| --- | --- |
| ![Calendar](docs/calendar.jpg) | ![Task](docs/task.jpg) |

| Status report | |
| --- | --- |
| ![Status report](docs/report.jpg) | |

| Team | Phone |
| --- | --- |
| ![Team](docs/team.jpg) | <img src="docs/mobile.jpg" alt="Board on a phone" width="260"> |

## Run it locally

Node.js 20.19 or newer.

```bash
git clone https://github.com/ShahzebFaisal5649/Task-Manager.git
cd Task-Manager/task-manager-mern/frontend
npm install
npm run dev:local
```

Open http://localhost:3000. `dev:local` uses an embedded Postgres (PGlite) stored in `.data/`, so there is no database to install. It ignores `DATABASE_URL`. Set `PORT` to use another port; `node scripts/dev-local.mjs start` serves a production build the same way.

## Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` (or `POSTGRES_URL`) | when deployed | Postgres connection string. Tables are created on first use in the `taskflow` schema |
| `GEMINI_API_KEY` | no | Lets Gemini read sentences and suggest steps |
| `GEMINI_MODEL` | no | Defaults to `gemini-3.5-flash-lite` |

Without `GEMINI_API_KEY`, sentences are read by a built-in parser (English dates, priority words, "in progress", `#tags`) and "Suggest steps" splits a list written in the description or title. With a key, the text you type is sent to Google's Gemini API, limited to 60 requests an hour per person; if Gemini fails, the built-in parser answers.

## Tests and checks

```bash
npm run lint
npm run typecheck
npm test          # 36 tests
npm run build
```

The API tests run the real request handler against PGlite. CI (GitHub Actions) runs the same four commands.

## Layout

```
task-manager-mern/frontend/
  app/          pages; app/api/[...path] hands every API call to server/
  server/       database, schema, sessions, routes
  components/   board, dialogs, shell
  context/      signed-in user and workspace data
  three/        the 3D views
  lib/          types, validation, parser, Gemini client, CSV
  tests/        Vitest
```

## Deploy

On Vercel, set the root directory to `task-manager-mern/frontend` and add `DATABASE_URL`. Without it the pages load but sign-up and sign-in answer that the database is not set.

## Limits

- No email: invite links are passed on by hand and addresses are not verified. A forgotten password can only be replaced with a recovery code made in Settings beforehand; without one the account cannot be recovered. A link lasts 7 days, admits one person and works only for the address it was made for.
- Open boards check for changes every four seconds; other screens refresh every 30 seconds. There is no live connection.
- Members' email addresses are shown to that project's owners and admins; members and viewers see names only.
- Sign-in is limited to 8 attempts per email address from one network in 15 minutes, and 200 per address from all networks together.
- A project holds up to 1,000 tasks; the home screens load the newest 2,000 tasks across your projects.
- CSV files carry tasks only: no checklists or comments. The JSON export leaves out sessions, invite links and other people's comments.
- Data from the earlier MongoDB version is not migrated.
