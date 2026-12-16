# FDE 90-Day Learning Path

A React app built from `90-Day FDE Switch Plan.xlsx`. It walks through the plan step by step, with YouTube lessons for each day.

## Run it

```bash
npm install
npm run dev      # open http://localhost:5173
```

## What's inside

- **13 weeks / 90 days / 217 hours**, taken from the spreadsheet (task, hours, type, resource, deliverable).
- **Next step** banner that jumps to your first day not yet marked done.
- **YouTube lessons** for 55 of the 90 days (70 videos). Every link was checked when the app was built. Every day also has a "More lessons on YouTube" search link.
- **Progress tracking**: mark days done, tick videos as watched, and keep notes for each day. This is saved in your browser's localStorage.
- **Start date** setting in the sidebar. All dates and the "Today" marker update to match.

## Edit the content

- Plan and videos: `src/data/plan.json`
- Weekly goals and month names: `src/data.ts`
