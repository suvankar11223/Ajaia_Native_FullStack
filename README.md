# Draftzi

**Author:** Suvankar

Draftzi is a collaborative document editor for writing, organizing, and sharing documents. The client is built with React and Vite, the API uses Node.js and Express, and Supabase provides authentication and PostgreSQL storage.

## Features

- Email and password sign-up and sign-in
- Personal and shared document libraries with search and sorting
- Rich-text editing with headings, lists, quotes, and inline formatting
- Versioned auto-save with offline draft retention and conflict feedback
- Invite and remove document collaborators
- Import `.txt` and `.md` files and export documents as Markdown
- Responsive editorial interface

## Technology

- **Client:** React, Vite, React Router, TanStack Query, Tiptap, Lucide, Sonner
- **API:** Node.js, Express, Supabase JavaScript client
- **Data and authentication:** Supabase Auth and PostgreSQL with row-level security

## Repository layout

```text
client/                    React application
server/                    Express API
supabase/migrations/       Database schema and policies
ARCHITECTURE.md            Architecture notes
AI_WORKFLOW.md             AI-assisted development notes
SUBMISSION.md              Assignment submission details
```

## Requirements

- Node.js `22.22.1` (see [`.node-version`](./.node-version))
- npm
- A Supabase project with Email/Password authentication enabled

## Supabase setup

1. Create a Supabase project and enable Email/Password authentication.
2. Apply [`supabase/migrations/20261217203707_draftroom_schema.sql`](./supabase/migrations/20261217203707_draftroom_schema.sql) in the Supabase SQL Editor.
3. Copy the example environment files and fill in the project URL and **public anon key**. Do not put a service-role key in the client.

PowerShell:

```powershell
Copy-Item .\client\.env.example .\client\.env
Copy-Item .\server\.env.example .\server\.env
```

macOS/Linux:

```sh
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Set these values:

**`client/.env`**

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
VITE_API_URL=http://localhost:5000/api
```

**`server/.env`**

```env
PORT=5000
SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
CLIENT_URL=http://localhost:5173
TRUST_PROXY_HOPS=0
```

Keep the `.env` files local; they are excluded by [`.gitignore`](./.gitignore). If Vite selects a different port, update `CLIENT_URL` to match the browser origin.

## Install and run

Install dependencies from the repository root:

```sh
cd server
npm ci
cd ../client
npm ci
```

Run the API and client in **separate terminals**, from the repository root:

```sh
cd server
npm start
```

```sh
cd client
npm run dev
```

Open the Vite URL printed in the client terminal (normally `http://localhost:5173`). Check the API at `http://localhost:5000/health`. Create an account from the sign-in page; this repository does not configure pre-created demo users.

## Checks

Run from the relevant project directory:

```sh
cd client
npm run lint
npm run build
```

```sh
cd server
npm test
```

## More information

- [Architecture](./ARCHITECTURE.md)
- [AI workflow](./AI_WORKFLOW.md)
- [Assignment submission](./SUBMISSION.md)
