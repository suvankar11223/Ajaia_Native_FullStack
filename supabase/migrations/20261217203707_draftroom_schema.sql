-- Draftroom SQL schema -- version 1.0
-- Author: Suvankar
-- Description: Multi-tenant document editor with Supabase Auth integration
-- Applies via: supabase db push or supabase start

-- =============================================================================
-- NOTE: This schema assumes Supabase is configured with:
--   - Email/Password authentication enabled
--   - public.users table synced from auth.users via sync_profile trigger
--   - Row Level Security (RLS) enabled on all user-facing tables
-- =============================================================================

-- Create the extensible schema under a private schema for internal functions/triggers
create schema if not exists draftroom_private;
revoke all on schema draftroom_private from public, anon, authenticated;
grant usage on schema draftroom_private to authenticated;

-- =============================================================================
-- public.users: Extended user profile synced from Supabase Auth
-- =============================================================================
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  created_at timestamptz not null default now(),
  constraint normalized_email check (email = lower(trim(email)))
);

comment on table public.users is 'Extended user profile, synced from auth.users via sync_profile trigger';
comment on column public.users.id is 'UUID, references auth.users(id)';
comment on column public.users.email is 'Lowercased, trimmed, unique email address';
comment on column public.users.created_at is 'Account creation timestamp';

-- =============================================================================
-- public.documents: Core document table with version tracking
-- =============================================================================
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  title text not null default 'Untitled Document'
    check (title = trim(title) and char_length(title) between 1 and 150 and title !~ '[[:cntrl:]]'),
  content text not null default ''
    check (octet_length(content) <= 1048576), -- 1MB limit
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1 check (version between 1 and 9007199254740991)
);

comment on table public.documents is 'Core document store: one row per document';
comment on column public.documents.owner_id is 'UUID referencing public.users who created this document';
comment on column public.documents.title is 'Document title (1-150 chars, no control characters)';
comment on column public.documents.content is 'Sanitized HTML content (canonical representation)';
comment on column public.documents.version is 'Optimistic concurrency version counter';

-- Indexes for common query patterns
create index if not exists documents_owner_id_idx on public.documents (owner_id);
create index if not exists documents_updated_at_idx on public.documents (updated_at desc);
comment on index documents_owner_id_idx is 'Supports owner-based document listing and RLS';
comment on index documents_updated_at_idx is 'Supports recent-documents ordering';

-- =============================================================================
-- public.document_shares: Many-to-many sharing junction table
-- =============================================================================
create table if not exists public.document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  shared_with_user_id uuid not null references public.users(id) on delete cascade,
  shared_at timestamptz not null default now(),
  unique (document_id, shared_with_user_id)
);

comment on table public.document_shares is 'Many-to-many sharing: which users have access to which documents';
comment on column public.document_shares.document_id is 'Document being shared';
comment on column public.document_shares.shared_with_user_id is 'User who has been granted access';
comment on column public.document_shares.shared_at is 'When the share was created';

-- Index for collaborator lookups
create index if not exists document_shares_recipient_idx on public.document_shares (shared_with_user_id, document_id);
comment on index document_shares_recipient_idx is 'Supports "Shared With Me" queries and collaborator checks';

-- =============================================================================
-- share_attempts: Rate-limiting for sharing attempts per user per minute
-- =============================================================================
create table if not exists draftroom_private.share_attempts (
  user_id uuid primary key references public.users(id) on delete cascade,
  window_start timestamptz not null,
  attempts integer not null default 0
);

alter table draftroom_private.share_attempts enable row level security;
revoke all on draftroom_private.share_attempts from public, anon, authenticated;
grant all on draftroom_private.share_attempts to authenticated;

-- =============================================================================
-- sync_profile: Trigger to keep public.users in sync with auth.users
-- =============================================================================
-- This trigger runs after insert or update of email on auth.users
-- It uses security definer with empty search_path to prevent privilege escalation
create or replace function draftroom_private.sync_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, created_at)
  values (new.id, nullif(lower(trim(new.email)), ''), coalesce(new.created_at, now()))
  on conflict (id) do update set email = excluded.email where public.users.email is distinct from excluded.email;
  return new;
end;
$$;

-- Drop existing trigger if re-running
drop trigger if exists draftroom_sync_profile on auth.users;
create trigger draftroom_sync_profile
after insert or update of email on auth.users
for each row execute function draftroom_private.sync_profile();

-- =============================================================================
-- Seed existing users from auth on migration apply
-- =============================================================================
insert into public.users (id, email, created_at)
select id, nullif(lower(trim(email)), ''), coalesce(created_at, now()) from auth.users
on conflict (id) do update set email = excluded.email;

-- =============================================================================
-- Enable Row Level Security
-- =============================================================================
alter table if exists public.users enable row level security;
alter table if exists public.documents enable row level security;
alter table if exists public.document_shares enable row level security;

-- Security definer helper avoids recursive RLS evaluation across documents and shares
create or replace function draftroom_private.is_collaborator(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.document_shares
    where document_id = p_id and shared_with_user_id = (select auth.uid())
  );
$$;

create or replace function draftroom_private.is_document_owner(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.documents
    where id = p_id and owner_id = (select auth.uid())
  );
$$;

-- =============================================================================
-- RLS Policies - public.users
-- =============================================================================
-- Users can only read their own profile
drop policy if exists read_own_profile on public.users;
create policy read_own_profile on public.users for select to authenticated
  using (id = (select auth.uid()));

-- RLS Policies - public.documents
-- =============================================================================
-- Authenticated users can read documents they own or have shared access to
drop policy if exists read_accessible_documents on public.documents;
create policy read_accessible_documents on public.documents for select to authenticated
  using (owner_id = (select auth.uid()) or draftroom_private.is_collaborator(id));

-- Authenticated users can create a document (they become the owner)
drop policy if exists create_owned_document on public.documents;
create policy create_owned_document on public.documents for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- Authenticated users can delete their own documents
drop policy if exists delete_owned_document on public.documents;
create policy delete_owned_document on public.documents for delete to authenticated
  using (owner_id = (select auth.uid()));

-- RLS Policies - public.document_shares
-- =============================================================================
-- Authenticated users can read shares if they are the recipient OR the document owner
drop policy if exists read_document_shares on public.document_shares;
create policy read_document_shares on public.document_shares for select to authenticated
  using (
    shared_with_user_id = (select auth.uid()) or draftroom_private.is_document_owner(document_id)
  );

-- Authenticated users can delete document shares if they are the document owner
drop policy if exists delete_owned_document_share on public.document_shares;
create policy delete_owned_document_share on public.document_shares for delete to authenticated
  using (draftroom_private.is_document_owner(document_id));

-- =============================================================================
-- save_document: Optimistic concurrency-controlled document update
-- =============================================================================
-- Private function: only callable via public wrapper with proper validation
create or replace function draftroom_private.save_document(p_id uuid, p_version bigint, p_title text, p_content text)
returns table (id uuid, title text, content text, version bigint, updated_at timestamptz) language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved public.documents;
  document_owner uuid;
begin
  -- Sign-in check
  if actor is null then
    raise sqlstate 'PT401' using message = 'Sign in to continue';
  end if;

  -- Validate: must send at least a title or content change, with a valid version
  if p_version is null or p_version < 1 or (p_title is null and p_content is null) then
    raise sqlstate 'PT400' using message = 'Send a version and a change';
  end if;

  -- Attempt update with version check (optimistic concurrency)
  update public.documents d
     set title = coalesce(p_title, d.title),
         content = coalesce(p_content, d.content),
         version = d.version + 1,
         updated_at = clock_timestamp()
   where d.id = p_id and d.version = p_version
     and (d.owner_id = actor or (p_title is null and draftroom_private.is_collaborator(p_id)))
  returning d.* into saved;

  if found then
    id := saved.id;
    title := saved.title;
    content := saved.content;
    version := saved.version;
    updated_at := saved.updated_at;
    return next;
    return;
  end if;

  -- Version not found - document may have been modified by someone else
  -- Determine ownership for error messaging
  select d.owner_id into document_owner from public.documents d
    where d.id = p_id and (d.owner_id = actor or draftroom_private.is_collaborator(p_id));

  if not found then
    raise sqlstate 'PT404' using message = 'Document not found';
  end if;

  -- Only the owner can rename a document; collaborators can only update content
  if p_title is not null and document_owner <> actor then
    raise sqlstate 'PT403' using message = 'Only owners can rename documents';
  end if;

  -- Version mismatch = conflict, do not silently overwrite
  raise sqlstate 'PT409' using message = 'Document version is stale';
end;
$$;

-- =============================================================================
-- public.save_document: Security invoker wrapper
-- =============================================================================
create or replace function public.save_document(p_id uuid, p_version bigint, p_title text, p_content text)
returns table (id uuid, title text, content text, version bigint, updated_at timestamptz) language sql security invoker set search_path = '' as $$
  select * from draftroom_private.save_document(p_id, p_version, p_title, p_content);
$$;

-- =============================================================================
-- share_document: Document sharing with email lookup, rate limiting, and conflict handling
-- =============================================================================
create or replace function draftroom_private.share_document(p_id uuid, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  recipient uuid;
  current_window timestamptz := date_trunc('minute', statement_timestamp());
begin
  -- Auth check: actor must be the document owner
  if actor is null or not exists (
    select 1 from public.documents where id = p_id and owner_id = actor
  ) then return 'missing_document'; end if;

  -- Validate email format
  if p_email is null or char_length(p_email) > 254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    return 'invalid_email';
  end if;

  -- Rate limiting: max 15 sharing attempts per minute per user
  insert into draftroom_private.share_attempts (user_id, window_start, attempts)
  values (actor, current_window, 1)
  on conflict (user_id) do update set window_start = excluded.window_start,
    attempts = case when counters.window_start = excluded.window_start then counters.attempts + 1 else 1 end
  where counters.window_start <> excluded.window_start or counters.attempts < 15;
  if not found then return 'limited'; end if;

  -- Look up recipient user by normalized email
  select id into recipient from public.users where email = lower(p_email);
  if recipient is null then return 'missing_recipient'; end if;

  -- Prevent self-sharing: users already own the document
  if recipient = actor then return 'self_share'; end if;

  -- Insert share junction row (idempotent: duplicate does nothing)
  insert into public.document_shares (document_id, shared_with_user_id) values (p_id, recipient)
    on conflict (document_id, shared_with_user_id) do nothing;

  if not found then return 'duplicate'; end if;
  return 'shared';
end;
$$;

-- =============================================================================
-- public.share_document: Security invoker wrapper
-- =============================================================================
create or replace function public.share_document(p_id uuid, p_email text)
returns text language sql security invoker set search_path = '' as $$
  select draftroom_private.share_document(p_id, p_email);
$$;

-- =============================================================================
-- list_document_shares: List all shares for a document (owner-only view)
-- =============================================================================
create or replace function draftroom_private.list_document_shares(p_id uuid)
returns table (id uuid, email text) language sql stable security definer set search_path = '' as $$
  select s.id, u.email
  from public.documents d
  join public.document_shares s on s.document_id = d.id
  join public.users u on u.id = s.shared_with_user_id
  where d.id = p_id and d.owner_id = (select auth.uid())
  order by s.shared_at;
$$;

-- =============================================================================
-- public.list_document_shares: Security invoker wrapper
-- =============================================================================
create or replace function public.list_document_shares(p_id uuid)
returns table (id uuid, email text) language sql stable security invoker set search_path = '' as $$
  select * from draftroom_private.list_document_shares(p_id);
$$;

-- =============================================================================
-- Revoke public exposure of internal functions
-- =============================================================================
revoke all on function
  draftroom_private.sync_profile(),
  draftroom_private.is_collaborator(uuid),
  draftroom_private.is_document_owner(uuid),
  draftroom_private.share_document(uuid, text),
  draftroom_private.list_document_shares(uuid)
  from public, anon, authenticated;

-- Grant execute only to authenticated users
grant execute on function draftroom_private.is_collaborator(uuid) to authenticated;
grant execute on function draftroom_private.is_document_owner(uuid) to authenticated;
grant execute on function draftroom_private.share_document(uuid, text) to authenticated;
grant execute on function draftroom_private.list_document_shares(uuid) to authenticated;

-- =============================================================================
-- Summary notes for implementers
-- =============================================================================
-- CANONICAL CONTENT REPRESENTATION: Sanitized HTML stored as TEXT (not JSONB)
--   - Tiptap content is converted to sanitized HTML via the `content()` backend validator
--   - Markdown import uses markdown-it with html: false, then renders to tagged HTML
--   - Markdown export uses a structured serializer (not regex-only regex)
--   - Never mix sanitized HTML with raw Tiptap JSON in the same column
--
-- RLS RECURSION SAFETY: Private functions use security definer with set search_path = ''
--   - This prevents the function from accidentally traversing RLS policies on
--     tables it shouldn't. is_collaborator and is_document_owner are safe because
--     they perform only their own scoped row checks.
--
-- OPTIMISTIC CONCURRENCY: Documents use a version field (bigint)
--   - Client must send current version when updating
--   - PT409 error returned on version mismatch
--   - Client should refetch and re-apply edits
--
-- SHARE RATE LIMITING: 15 attempts per minute per user via share_attempts table
--   - Window truncation to minute granularity for reset logic
--   - Backoff: if window changed, reset counter; otherwise increment
--
-- PRIVILEGE ESCALATION PREVENTION:
--   - sync_profile uses set search_path = '' to prevent schema hopping
--   - All RPC functions use security definer but validate auth.uid() explicitly
--   - Service-role key should NEVER be exposed as VITE_ env var
--   - Frontend anon key only, service role strictly server-side