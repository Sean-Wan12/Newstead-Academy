-- Newstead Academy app: database schema for Supabase (Postgres).
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste this file -> Run.
-- Safe to run again: every statement checks whether its object already exists.
--
-- One table holds every record. The app reaches it only from server code (Vercel functions)
-- with the service_role or secret key, which bypasses row level security. Row level security is
-- ENABLED with NO policies, and the anon and authenticated roles have no privileges, so the
-- public (anon/publishable) key can read and write nothing.

create table if not exists public.records (
  collection text        not null,
  id         text        not null,
  data       jsonb       not null,
  version    bigint      not null default 1,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

comment on table public.records is 'Newstead app records. One row per record: collection (e.g. children), id, and the record as JSON. Server access only.';

-- Every update adds 1 to version. The app writes "only if version is still N" and retries
-- when someone else saved first, so two people saving at once never lose a change.
create or replace function public.records_bump_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists records_bump_version on public.records;
create trigger records_bump_version
  before update on public.records
  for each row execute function public.records_bump_version();

-- Lock the table down: row level security on, no policies, no grants for public roles
alter table public.records enable row level security;
revoke all on table public.records from anon, authenticated;
revoke all on function public.records_bump_version() from anon, authenticated;

-- Indexes for the equality filters the app sends (collection plus one field of data)
create index if not exists records_location_idx on public.records (collection, (data->>'locationId'));
create index if not exists records_child_idx    on public.records (collection, (data->>'childId'));
create index if not exists records_room_idx     on public.records (collection, (data->>'roomId'));
create index if not exists records_date_idx     on public.records (collection, (data->>'date'));
create index if not exists records_user_idx     on public.records (collection, (data->>'userId'));
create index if not exists records_email_idx    on public.records (collection, (data->>'email'));
create index if not exists records_username_idx on public.records (collection, (data->>'username'));
create index if not exists records_subject_idx  on public.records (collection, (data->>'subjectId'));
