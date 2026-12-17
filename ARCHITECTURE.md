# Architecture Decisions

## Tech Stack Choice
- **React + Vite**: The client is a single-page application with fast local development and production builds.
- **Tailwind CSS v4**: Integrated through the Vite plugin. The Editorial interface itself uses shared CSS tokens and authored component styles.
- **Tiptap**: A headless rich-text editor that provides editing commands while the application controls the toolbar and writing surface.
- **Supabase**: Provides authentication and PostgreSQL. The API forwards the signed-in user's token with the public anon key, so database RLS applies to document requests.
- **Express**: Provides authenticated document and sharing endpoints, validates inputs, and handles text/Markdown imports. Markdown export is performed in the client.

## Database Design
- **Users**: `public.users` profile rows mirrored from Supabase Auth.
- **Documents**: `public.documents` stores sanitized HTML content, ownership, metadata, and an optimistic-concurrency version.
- **Document Shares**: `public.document_shares` links documents to collaborator accounts.
- **Share Attempts**: `draftroom_private.share_attempts` stores the database-level per-user sharing rate-limit window.

## Tradeoffs & Prioritization
- **Light theme**: The interface intentionally supports a light theme only.
- **Versioned auto-save**: Saves are debounced and include the last-read version. A stale write returns a conflict instead of overwriting newer content; the editor retains the local draft and offers a reload action.
- **No live co-editing**: Shared users can edit the same document, but the application does not implement live cursors or automatic CRDT-based merging.

## Future Improvements
- **Presence Bubbles**: Implementing real-time user presence (who's online).
- **Yjs/CRDTs**: Adding character-level synchronization for high-concurrency editing.
- **Folders/Tags**: Better document organization for scaling teams.
