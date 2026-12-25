# PDC16_VolunteerGrid

Dual-role Volunteer Management & Hiring Platform built with **Node.js, Express, Neon Postgres, and Vercel Serverless**.

## Features
- **Landing / Role Switch:** Separate Volunteer and Manager/Hirer portals.
- **Volunteer Flow:** Browse events → Inspect details → Mark Interested → Mutual phone unlock → Track status → Toggle assigned Task Sheet checkboxes (`Completed` / `Not Completed`).
- **Manager Flow:** Create & publish events → Inspect interested volunteers → Express mutual interest (unlock phone numbers) → Hire / Reject → Manage live Hired Roster & Event Task Sheet.

## Deploy on Vercel
1. Push this repo to GitHub.
2. Import into Vercel and connect a **Neon Postgres** database (`DATABASE_URL`).
3. Add Environment Variables: `JWT_SECRET` and `NODE_ENV=production`.
4. Redeploy.
