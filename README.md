# FDE 90-Day Learning Path

A React app built from `90-Day FDE Switch Plan.xlsx`. It walks through the plan one day at a time, with YouTube lessons for every day. Each person signs up for an account, and their progress is saved on the server.

## Run it

Requires Node.js 22.18 or newer. The server uses Node's built-in SQLite and runs TypeScript directly.

```bash
npm install
npm run dev      # API on :3001 + React app on http://localhost:5173
```

Open http://localhost:5173, create an account, and start.

### Production

```bash
npm run build
npm start        # serves the app and API together on http://localhost:3001 (set PORT to change)
```

## What's inside

- **13 weeks / 90 days / 217 hours**, taken from the spreadsheet (task, hours, type, resource, deliverable).
- **YouTube lessons for all 90 days** (114 videos). Every link was checked when the app was built. Each day also has a "More lessons on YouTube" search link.
- **Accounts**: sign up and log in with a username and password. Passwords are hashed with scrypt. Sessions use an httpOnly cookie and last 30 days. After 10 failed logins in a row, that username is locked for 15 minutes.
- **Progress for each user**: days done, watched videos, notes and start date are saved to that user's account automatically. Saving happens 0.6 seconds after each change, and the sidebar shows when it's done.
- **Import**: progress saved in the browser by the earlier version of the app can be imported into an account once.

## Project layout

| Path | What |
|---|---|
| `src/data/plan.json` | The 90 days and their videos (edit to swap videos) |
| `src/data.ts` | Weekly goals, month names, helpers |
| `src/App.tsx` | Login check + the planner UI |
| `src/AuthScreen.tsx` | Log in / sign up screen |
| `src/api.ts` | Calls to the server |
| `server/index.ts` | Fastify API: `/api/signup`, `/api/login`, `/api/logout`, `/api/me`, `/api/progress` |
| `server/auth.ts` | Password hashing, session tokens, login limits |
| `server/db.ts` | SQLite tables (users, sessions, progress) |
| `server/data/app.db` | The database file (created on first run; back it up to keep everyone's progress) |
