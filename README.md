# PDC16_VolunteerGrid

## Problem Statement

In real-life college fests, NGO drives, community campaigns, and multi-day event operations (such as campus collectives and teams like Prera), organizing volunteers is rarely just a form submission. Event managers routinely deal with last-minute drop-offs, unverified applicants, scattered spreadsheets, and premature contact sharing before either side knows if the fit is real. At the same time, volunteers often lack transparency into event briefs, pay-scales or perks, whether their application actually moved forward, what tasks are expected of them on ground, and how to prove their participation afterward.

**VolunteerGrid** addresses this friction by bringing opportunity discovery, mutual contact unlocking, hiring/rejection workflows, live event task sheets, and downloadable completion certificates into a single dual-role web application.

## Hosted Deployment

- **Live Vercel URL:** https://pdc-16-volunteer-grid.vercel.app/

## Solution

VolunteerGrid separates **Volunteer** and **Manager / Hirer** experiences behind role-aware authentication and PostgreSQL-backed state:

- **Open landing & isolated auth gates:** Visitors land on an editorial overview with separate Volunteer and Manager/Hirer portals, each keeping Login and Create Account in distinct boxes.
- **Role-scoped workflows:** Volunteers browse and inspect events, express interest with an optional note, track accepted events, check off tasks, and generate a formal white-and-black PNG certificate of completion. Managers publish event cards and manage each event through three tabs: **Requests**, **Approvals**, and **Task Manager**.
- **Privacy-first phone exchange:** Contact numbers remain hidden initially and unlock upon mutual interest or hiring.
- **Serverless-ready persistence:** Uses Express routed through `api/index.js` on Vercel with Neon Postgres and automatic table initialization on first query.

## Project Structure

```text
PDC16_VolunteerGrid/
├── api/
│   └── index.js          # Vercel serverless entry point exporting the Express app
├── public/
│   ├── index.html        # App shell, navigation chrome, theme toggle mount
│   ├── styles.css        # Dark/Light themes, Volcanic Obsidian/Lime/Coral accents, sheets
│   └── app.js            # Client state, SPA views, task checkboxes, Canvas certificate generator
├── db.js                 # Neon Postgres connection pool & idempotent schema bootstrap
├── server.js             # Auth, RBAC middleware, event/application/task REST API & static hosting
├── package.json          # Project metadata and runtime dependencies
├── vercel.json           # API rewrite to /api/index.js and SPA fallback
├── .env.example          # Sample environment variable keys
└── README.md             # Project documentation
```

## Working
- **Landing & Auth:** Open home view with separate Volunteer and Manager portals; Login and Create Account stay in separate boxes; Dark/Light theme toggle.
- **Volunteer Flow:** Browse & inspect events → `I'm Interested` with optional note → Track status (`My Applications`) → Toggle `Completed` / `Not Completed` tasks → Download white & black PNG certificate (`Accepted / Certificates`).
- **Manager Flow:** Publish event cards → `Manage` (no inspect button) → `Requests` (unlock phone, hire/reject), `Approvals` (roster), `Task Manager` (add/delete tasks & completion sheet).
- **Privacy & Sync:** Phone numbers unlock only on mutual interest or hiring; Neon Postgres persists users, events, applications, tasks, and completions.

## Tech Stack
- **Backend & Hosting:** Node.js, Express, Vercel Serverless (`api/index.js`, `vercel.json`)
- **Database & Auth:** Neon Postgres (`pg`), JWT (`httpOnly` `vg_token` cookie), `bcryptjs`
- **Frontend:** Vanilla HTML/CSS/JS SPA, CSS variables theme toggle, HTML5 Canvas certificate export

## Dependencies
- `bcryptjs` (`^2.4.3`) — password hashing
- `cookie-parser` (`^1.4.7`) — auth cookie parsing
- `dotenv` (`^16.4.7`) — local `.env` loading
- `express` (`^4.21.2`) — REST API & static files
- `jsonwebtoken` (`^9.0.2`) — session tokens
- `pg` (`^8.13.1`) — Neon Postgres pool