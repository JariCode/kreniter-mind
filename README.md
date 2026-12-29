# Kreniter Mind

**Beyond notes. Map your mind with AI.**

Kreniter Mind is a workspace that brings projects, tasks, notes, files, calendar, time tracking and AI assistance into one place.

The goal is a workspace where information is not just stored, but connected and turned into something useful. Kreniter, the built-in AI assistant, understands the context of your projects and helps you work with your information.

Kreniter Mind runs as a web application and is designed to become a Windows desktop application (Electron).

## Features

- **Dashboard** with customizable widgets (add, remove and reorder; layout is saved per user)
- **Projects** with status, color, description and repository link
- **Tasks and subtasks** with a kanban board, drag and drop, priorities, estimates, start, due and completion dates
- **Time tracking** with a persistent timer (pause, resume, stop) that survives page reloads and syncs between tabs
- **Notes** organized by priority
- **Files and folders** stored in MongoDB GridFS (up to 100 MB per file) with preview, text editor, download, rename and move
- **Calendar** with day, week and month views, events and task dates
- **Timeline** of dated tasks per project
- **Reports** per project with tasks, tracked time, dates and notes, printable and exportable as PDF
- **Settings** saved per user, with eight themes (four light, four dark)
- **AI Assistant (Kreniter)**
  - chat with saved conversations and project context
  - creates, updates and deletes tasks, notes, projects and calendar events, always only after the user confirms the action
  - voice input, text-to-speech, image generation and file attachments
- **Coding AI**
  - answers questions about the code of a project's public GitHub repository, finds bugs, explains the structure and suggests fixes as diffs
  - read-only: it never writes to the repository and never runs code, tests or builds; the user makes the changes
  - the repository is cloned to the server (shallow, without files over 1 MB) and read with tools, never sent to the model whole

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React, Vite, JavaScript |
| Backend | Node.js, Express |
| Database | MongoDB Atlas (Mongoose, GridFS) |
| Authentication | Clerk |
| AI | OpenAI API |
| Desktop | Electron (planned) |
| Testing | Robot Framework, OWASP ZAP |

## Project structure

```
kreniter-mind/
├── frontend/
│   ├── public/            static assets
│   └── src/
│       ├── api/           API requests (api.js = shared request logic)
│       ├── components/    reusable UI components
│       ├── pages/         main views
│       ├── utils/         shared helper functions
│       ├── App.jsx
│       └── main.jsx
└── backend/
    ├── ai/                AI Assistant tools
    ├── coding/            Coding AI: repository clones and read-only tools
    ├── middleware/        authentication, rate limits, input sanitizing
    ├── models/            Mongoose models
    ├── routes/            API routes
    ├── utils/             shared helpers and database connection
    └── server.js
```

## Getting started

### Requirements

- Node.js 20 or newer
- MongoDB Atlas database
- Clerk application
- OpenAI API key
- git on the backend server (for Coding AI)

### Backend

```
cd backend
npm install
npm run dev
```

The backend runs at `http://localhost:5000`.

### Frontend

```
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`.

## Environment variables

Create a `.env` file in both `backend` and `frontend`. The `.env` files are not committed.

### backend/.env

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `CLERK_SECRET_KEY` | Clerk secret key |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Signing secret of the Clerk webhook (account deletion) |
| `OPENAI_API_KEY` | OpenAI API key |
| `OPENAI_MODEL` | Optional, overrides the default chat model |
| `OPENAI_IMAGE_MODEL` | Optional, overrides the default image model |
| `OPENAI_CODING_MODEL` | Optional, the Coding AI model; defaults to `OPENAI_MODEL` |
| `CODING_AI_MAX_REPO_MB` | Optional, the largest repository clone Coding AI reads, in MB; defaults to 150 |
| `RATE_LIMIT_CODING_AI_MAX` | Optional, Coding AI questions per user in 15 minutes; defaults to 30 |
| `RATE_LIMIT_CODING_REPO_MAX` | Optional, Coding AI file browser requests (tree, file, search) per user in 15 minutes; defaults to 300 |
| `ALLOWED_ORIGINS` | Comma-separated list of allowed frontend origins (CORS) |
| `PORT` | Optional, defaults to 5000 |

### frontend/.env

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend API address, e.g. `http://localhost:5000/api` |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `VITE_BASE_PATH` | The app's folder on the web server, `/krenitermind/` in production; defaults to `/`. Must match `RewriteBase` in `frontend/public/.htaccess` |
| `VITE_LEGAL_CONTACT_EMAIL` | Optional, the contact address shown on the Privacy Policy and Terms of Service pages |

## Production build

```
cd frontend
npm run build
npm run preview
```

The security headers (Content-Security-Policy and others) are in `frontend/public/.htaccess`. The build fills in the backend and Clerk addresses from `VITE_API_URL` and `VITE_CLERK_PUBLISHABLE_KEY` and writes the result to `dist/.htaccess`; it stops if either is missing. `npm run preview` sends the same headers from `dist/.htaccess`, so the policy can be tested locally.

The Privacy Policy (`/privacy`) and Terms of Service (`/terms`) open as dialogs on top of the app but have their own addresses, so the web server must open `index.html` for unknown paths. `frontend/public/.htaccess` does this on Apache for the `/krenitermind/` folder.

Signing in and up happens in the app: in a dialog on the landing page and on the app's own pages `/sign-in` and `/sign-up`, never in Clerk's Account Portal. In production, set these addresses in the Clerk Dashboard under Paths, and create invitations with the sign-up page as the redirect URL (`redirect_url`), e.g. `https://example.com/krenitermind/sign-up`.

## Security

- Every API route except `/api/health` requires authentication.
- Every database query is scoped to the signed-in user, and references to other data are checked for ownership.
- The AI Assistant never changes data without the user's confirmation.
- Coding AI only reads public GitHub repositories. Git runs without a shell, hooks, credentials, submodules or LFS, and without network access after the clone; repository content is treated as data, never as instructions.
- Deleting the account removes all of the user's data through a Clerk webhook.
- Helmet, a CORS allowlist, per-user rate limits and NoSQL injection protection are used in the backend.
- API keys are kept only in the backend environment variables.

## Testing

The application is tested with an automated Robot Framework test suite covering functionality, access control, injections, XSS and accessibility, together with manual testing and automated tools such as OWASP ZAP.

## Roadmap

- More settings (notifications, AI, data)
- Electron desktop application