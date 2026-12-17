# Draftzi

*A collaborative document editor for writing, organizing, and sharing documents.*

**Author:** Suvankar

Draftzi pairs a React and Vite client with a Node.js and Express API. Supabase provides authentication and PostgreSQL storage. The API forwards each authenticated user's token to Supabase, where row-level security and database functions enforce document access.

## Contents

[Features](#features) · [Architecture](#architecture) · [Technology](#technology) · [Setup](#setup) · [Run](#run) · [Checks](#checks) · [Docs](#docs)

## Features

- Email and password sign-up and sign-in
- Personal and shared document libraries with search and sorting
- Rich-text editing with headings, lists, quotes, and inline formatting
- Versioned auto-save with offline draft retention and conflict feedback
- Invite and remove document collaborators
- Import `.txt` and `.md` files, and export documents as Markdown
- Responsive editorial interface

## Architecture

Three layers have distinct responsibilities:

```mermaid
flowchart LR
    C["Browser client<br/>React, Vite, Tiptap"]
    A["Supabase Auth"]
    API["Express API"]
    REST["Supabase Data API"]
    DB[("PostgreSQL<br/>RLS and RPC functions")]

    C -->|sign in and sign up| A
    C -->|API requests with access token| API
    API -->|Supabase client with anon key and user token| REST
    REST -->|RLS-protected queries and RPCs| DB
    A -.->|auth.users profile-sync trigger| DB
```

| Layer | Responsibility |
| --- | --- |
| Client | Authentication UI, editor, document libraries, offline drafts, and conflict handling |
| API | Verifies access tokens, validates requests, and uses a user-scoped Supabase client |
| Database | Applies RLS and RPC authorization; enforces ownership, sharing, and version-checked writes |

The API uses the public anon key together with the signed-in user's access token; it does not use a service-role client. PostgreSQL is the final authority: ordinary table operations are governed by RLS, while security-definer RPC implementations perform explicit owner/collaborator checks using the authenticated user's ID. Authentication changes are mirrored from `auth.users` into `public.users` by a database trigger.

### Saving a document

Each save includes the version the editor last read. The database updates the row only if that version is still current.

```mermaid
sequenceDiagram
    participant E as Editor
    participant A as API
    participant R as Supabase Data API
    participant D as PostgreSQL

    E->>A: PATCH content and version N
    A->>R: Call public.save_document
    R->>D: Invoke private version-checked function
    alt Version N is current
        D-->>R: Updated row, version N + 1
        R-->>A: Updated document
        A-->>E: HTTP 200
    else Version is stale
        D-->>R: PT409 conflict
        R-->>A: Database conflict
        A-->>E: HTTP 409 Conflict
        E->>E: Keep local draft and offer reload
    end
```

If the network drops, unsaved edits are retained in the browser and scheduled for saving when the connection returns. Stale writes are reported as conflicts rather than silently overwriting newer content. Sharing supports multiple editors, but does not provide live cursors or automatic character-by-character merging.

### Data model

| Table | Purpose |
| --- | --- |
| `public.users` | Profile rows mirrored from `auth.users`; stores normalized email addresses |
| `public.documents` | Document owner, title, sanitized HTML content, version, and timestamps |
| `public.document_shares` | User-to-document access grants, unique per document and recipient |
| `draftroom_private.share_attempts` | Per-user counter used to rate-limit sharing attempts |

Document content is sanitized HTML in a text column, limited to 1 MiB. Titles are trimmed, 1-150 characters, and cannot contain control characters.

### Permissions

| Action | Owner | Collaborator |
| --- | :---: | :---: |
| Read the document | Yes | Yes |
| Edit content | Yes | Yes |
| Rename | Yes | No |
| List or change collaborators | Yes | No |
| Delete | Yes | No |

### Security model

- RLS is enabled on `public.users`, `public.documents`, and `public.document_shares`.
- Private RPC implementations and policy helpers use `SECURITY DEFINER` with an empty `search_path`; RPC implementations check the authenticated user and enforce ownership or collaborator rules.
- Public RPC entry points (`save_document`, `share_document`, and `list_document_shares`) are `SECURITY INVOKER` wrappers.
- The database limits sharing to 15 attempts per user per minute.
- The client uses only the public anon key; never expose a service-role key in client configuration.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for additional design notes.

## Technology

| Area | Stack |
| --- | --- |
| Client | React, Vite, React Router, TanStack Query, Tiptap, Lucide, Sonner |
| API | Node.js, Express, Supabase JavaScript client |
| Data and authentication | Supabase Auth, PostgreSQL, row-level security |

## Repository layout

```text
client/                    React application
server/                    Express API
supabase/migrations/       Database schema and policies
ARCHITECTURE.md            Architecture notes
AI_WORKFLOW.md             AI-assisted development notes
SUBMISSION.md              Assignment submission details
```

## Setup

### Requirements

- Node.js `22.22.1` (see [`.node-version`](./.node-version))
- npm
- A Supabase project with Email/Password authentication enabled

### 1. Create the database

Apply [`supabase/migrations/20261217203707_draftroom_schema.sql`](./supabase/migrations/20261217203707_draftroom_schema.sql) in the Supabase SQL Editor.

### 2. Add environment files

PowerShell:

```powershell
Copy-Item .\client\.env.example .\client\.env
Copy-Item .\server\.env.example .\server\.env
```

macOS and Linux:

```sh
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Fill in your Supabase project URL and **public anon key**.

`client/.env`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
VITE_API_URL=http://localhost:5000/api
```

`server/.env`:

```env
PORT=5000
SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
CLIENT_URL=http://localhost:5173
TRUST_PROXY_HOPS=0
```

Keep `.env` files local; they are excluded by [`.gitignore`](./.gitignore). If Vite selects a different port, update `CLIENT_URL` to match the browser origin. The API does not require the service-role key.

### 3. Install dependencies

Run these commands from the repository root:

```sh
cd server
npm ci
cd ../client
npm ci
```

## Run

Start the API and client in **separate terminals**, from the repository root.

Terminal 1:

```sh
cd server
npm start
```

Terminal 2:

```sh
cd client
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`. The API health check is at `http://localhost:5000/health`. Create an account on the sign-in page; no demo users are pre-configured.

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

## Docs

- [Architecture](./ARCHITECTURE.md)
- [AI workflow](./AI_WORKFLOW.md)
- [Assignment submission](./SUBMISSION.md)
