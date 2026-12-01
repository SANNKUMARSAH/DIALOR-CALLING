# DIALOR CALLING

DIALOR CALLING is a web-based CRM and dialer for managing leads,
customers, projects, tasks, call records, and follow-ups.

**[Open the live app](https://dialor-calling.onrender.com/)** · Sign-in required

## Features

- Dashboard with call activity and history
- Lead, customer, and contact management
- Project and task management
- Call dispositions, notes, and calendar follow-ups
- Admin and employee workspaces
- Twilio Voice integration for browser calling

## Tech Stack

TypeScript, Vite, Node.js, Express, Supabase, and Twilio Voice.
Hosted on Render.

## Run Locally

From the repository root, install dependencies:

```bash
npm ci --prefix backend
npm ci --prefix frontend
```

Create `backend/.env` with your own Supabase project values:

```dotenv
PORT=5000
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
```

Start the backend and frontend in separate terminals:

```bash
npm --prefix backend run dev
```

```bash
npm --prefix frontend run dev
```

Open the URL printed by Vite. Keep `.env` and secret keys out of Git.

## Voice Setup

Live calling requires Twilio credentials and a public HTTPS webhook.
Use `backend/voice.env.example` as the configuration reference.
The deployed login page is live. End-to-end calling on Render is
pending verification.
