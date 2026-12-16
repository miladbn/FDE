# FDE 90-Day Learning Path

A React app built from `90-Day FDE Switch Plan.xlsx`. It walks through the plan one day at a time, with YouTube lessons for every day, an AI tutor, weekly quizzes, and progress saved to each user's account.

## Run it locally

Requires **Node.js 24** and **pnpm** (`corepack enable` installs the right pnpm version).

```bash
pnpm install
pnpm dev          # API on :3001 + React app on http://localhost:5173
```

| Command | What it does |
|---|---|
| `pnpm dev` | Runs the API and the app with hot reload |
| `pnpm test` | Runs the API and schedule tests (Vitest) |
| `pnpm typecheck` | Type-checks the app and the server |
| `pnpm build` | Type-checks, then builds the app into `dist/` |
| `pnpm start` | Serves the built app and the API together on `PORT` (default 3001) |

### Environment variables (all optional)

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Turns on the AI tutor (Claude Opus 5.5). Without it the tutor panel explains that it isn't set up. |
| `TUTOR_DAILY_LIMIT` | Tutor messages per user per day (default 50) |
| `SENTRY_DSN` | Sends server errors to Sentry |
| `PORT` | Port to listen on (default 3001) |
| `DB_PATH` | Where the SQLite database lives (default `server/data/app.db`; `/data/app.db` in Docker) |

For local development you can also sign in with `ant auth login` instead of setting a key, then start the server with `TUTOR_ENABLED=1`.

## Deploy to Railway

The app is one Docker container: the Node server serves both the API and the built React app. The SQLite database lives on a volume.

1. In Railway: **New Project → Deploy from GitHub repo**, and pick this repo. Railway finds the `Dockerfile` and `railway.json`.
2. Open the service and choose **Settings → Volumes → Add volume**. Set the mount path to `/data`.
3. Under **Variables**, add `RAILWAY_RUN_UID=0`. Railway mounts volumes as root, and without this the app can't write its database. Add `ANTHROPIC_API_KEY` to turn on the tutor, and `SENTRY_DSN` if you use Sentry. Railway sets `PORT` itself.
4. Under **Settings → Networking**, choose **Generate Domain**. Railway checks `/api/health` before switching traffic to a new deploy.

Every push to `main` redeploys. In Railway's service settings, turn on **Wait for CI** so it deploys only after the GitHub Actions checks pass.

**Render** also works: create a *Web Service* from the repo, choose the Docker runtime, and add a *Persistent Disk* mounted at `/data`. Render's free plan has no disks, so it needs a paid instance.

> Vercel can't run this app: Vercel has no long-running server and no lasting disk for the database. If the repo is connected to Vercel, disconnect it there so pushes stop triggering failed builds.

### Run the production container locally

```bash
docker compose up --build    # http://localhost:3001, data kept in the "fde-data" volume
```

## Features

- **90 days / 13 weeks / 217 hours** from the spreadsheet, with YouTube lessons for every day (114 videos).
- **Accounts**: passwords hashed with scrypt, httpOnly session cookies, a lockout after 10 failed logins, password change (signs out other devices), account deletion, and progress export/import as JSON.
- **Catch-up mode**: when you fall behind, unfinished days move forward from today, the app shows the new finish date, and it warns you when a week is overloaded.
- **Streak + activity calendar**, and **actual vs planned hours** for each day.
- **Your work**: save a repo/PR/video link for each day; "My work" collects them as Markdown for your CV.
- **AI tutor** for each day: explain, quiz me, review my work, or a free chat. Answers stream in, and the API key stays on the server.
- **Weekly self-check quiz**, with scores saved to your account.
- **Mentor share link**: a read-only page at `/share/<token>`. Notes are hidden unless you allow them, and you can rotate or revoke the link.
- **Dark mode**, and an **installable app** (PWA) with an offline shell. Installing on a phone needs the deployed HTTPS URL.

## Project layout

| Path | What |
|---|---|
| `src/data/plan.json` | The 90 days and their videos |
| `src/data/quizzes.ts` | Weekly quiz questions |
| `src/data.ts` | Weekly goals, month names, helpers |
| `src/schedule.ts` | Catch-up scheduling, overload check, streaks (tested in `schedule.test.ts`) |
| `src/Planner.tsx` | The main page; also used read-only for shared links |
| `src/DayCard.tsx`, `Tutor.tsx`, `Quiz.tsx`, `Settings.tsx`, `MyWork.tsx`, `Activity.tsx` | UI pieces |
| `server/app.ts` | Fastify routes: auth, progress, account, share, health (tested in `app.test.ts`) |
| `server/tutor.ts` | AI tutor endpoint (Claude API, streamed with Server-Sent Events) |
| `server/progress.ts` | Validates everything saved to a user's progress |
| `server/db.ts` | SQLite tables |
| `Dockerfile`, `docker-compose.yml`, `railway.json` | Deployment |
| `.github/workflows/ci.yml` | CI: type-check, test, build, and a Docker image health check |
