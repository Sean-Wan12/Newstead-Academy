-- Part 1: enrolment dates, and who to call or hand a child to.

alter table public.children
  add column start_date date,
  add column end_date date,
  add constraint children_dates_in_order check (end_date is null or start_date is null or end_date >= start_date);

create table public.child_contacts (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  relationship text check (length(relationship) <= 60),
  phone text check (length(phone) <= 40),
  email text check (length(email) <= 200),
  can_pick_up boolean not null default false,
  is_emergency boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.child_contacts (child_id);
create index on public.child_contacts (location_id);

-- Location always comes from the child, whatever the request says.
create or replace function private.set_contact_location()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  select location_id into new.location_id from public.children where id = new.child_id;
  if new.location_id is null then raise exception 'Unknown child'; end if;
  return new;
end $$;
revoke all on function private.set_contact_location() from public, anon;

create trigger child_contacts_location before insert or update on public.child_contacts
  for each row execute function private.set_contact_location();

-- If a child moves to the other centre, their contacts move with them.
create or replace function private.move_contacts_with_child()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.child_contacts set location_id = new.location_id where child_id = new.id;
  return new;
end $$;
revoke all on function private.move_contacts_with_child() from public, anon;

create trigger children_move_contacts after update of location_id on public.children
  for each row when (old.location_id is distinct from new.location_id)
  execute function private.move_contacts_with_child();

alter table public.child_contacts enable row level security;
revoke all on public.child_contacts from anon;
grant select, insert, update, delete on public.child_contacts to authenticated;

-- Staff at the centre can look up who to call. Parents can't: one parent may not be
-- allowed to see the other's details.
create policy "contacts read" on public.child_contacts for select to authenticated
  using (private.is_admin() or private.is_staff_at(location_id));
-- Only admins and that centre's director can change who may collect a child.
create policy "contacts insert" on public.child_contacts for insert to authenticated
  with check (private.is_admin() or private.is_director_at(location_id));
create policy "contacts update" on public.child_contacts for update to authenticated
  using (private.is_admin() or private.is_director_at(location_id))
  with check (private.is_admin() or private.is_director_at(location_id));
create policy "contacts delete" on public.child_contacts for delete to authenticated
  using (private.is_admin() or private.is_director_at(location_id));
