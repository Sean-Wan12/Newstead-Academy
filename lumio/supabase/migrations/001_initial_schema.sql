-- Lumio: initial schema, row-level security, storage
-- Region: ca-central-1 (Montreal). All child data stays in Canada.

-- ============ Types ============
create type public.user_role as enum ('admin', 'director', 'teacher', 'parent');
create type public.attendance_status as enum ('present', 'absent', 'checked_out');
create type public.activity_type as enum ('meal', 'nap', 'bathroom', 'photo', 'note', 'incident');

-- ============ Tables ============
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  location_id uuid references public.locations(id) on delete set null,
  full_name text,
  email text,
  role public.user_role not null default 'parent',
  created_at timestamptz not null default now()
);

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  name text not null,
  age_group text not null,
  max_ratio int not null check (max_ratio > 0),
  created_at timestamptz not null default now()
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  classroom_id uuid references public.classrooms(id) on delete set null,
  first_name text not null,
  last_name text not null,
  dob date not null,
  allergies text,
  medical_notes text,
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.parent_children (
  parent_id uuid not null references public.profiles(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  relationship text,
  primary key (parent_id, child_id)
);

-- location_id is copied from the child by trigger, so RLS can check it directly.
create table public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  classroom_id uuid references public.classrooms(id) on delete set null,
  -- Toronto date, not server (UTC) date: a 9 pm check-out stays on the right day.
  date date not null default (now() at time zone 'America/Toronto')::date,
  check_in_at timestamptz,
  checked_in_by uuid references public.profiles(id),
  check_out_at timestamptz,
  checked_out_by uuid references public.profiles(id),
  status public.attendance_status not null default 'present',
  created_at timestamptz not null default now(),
  unique (child_id, date)
);

create table public.daily_activities (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  classroom_id uuid references public.classrooms(id) on delete set null,
  logged_by uuid not null default auth.uid() references public.profiles(id),
  activity_type public.activity_type not null,
  details jsonb not null default '{}'::jsonb,
  notes text,
  media_urls text[] not null default '{}',
  logged_at timestamptz not null default now()
);

-- ============ Indexes ============
create index on public.profiles (location_id);
create index on public.classrooms (location_id);
create index on public.children (location_id);
create index on public.children (classroom_id);
create index on public.parent_children (child_id);
create index on public.attendance_logs (location_id, date);
create index on public.attendance_logs (classroom_id, date);
create index on public.daily_activities (child_id, logged_at);
create index on public.daily_activities (location_id, logged_at);
create index on public.daily_activities (classroom_id);

-- ============ Private helpers (not exposed through the API) ============
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.my_role()
returns public.user_role language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = (select auth.uid()) $$;

create or replace function private.my_location()
returns uuid language sql stable security definer set search_path = ''
as $$ select location_id from public.profiles where id = (select auth.uid()) $$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select role = 'admin' from public.profiles where id = (select auth.uid())), false) $$;

-- Director or teacher assigned to this location
create or replace function private.is_staff_at(loc uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role in ('director', 'teacher') and location_id = loc
  )
$$;

create or replace function private.is_director_at(loc uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'director' and location_id = loc
  )
$$;

create or replace function private.is_parent_of(child uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.parent_children
    where parent_id = (select auth.uid()) and child_id = child
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ============ Triggers ============
-- New sign-ups get a 'parent' profile with no location and no children: they see nothing
-- until an admin links them. Role is never read from user-supplied metadata.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Attendance/activities: copy location from the child, and refuse a classroom from another location.
create or replace function private.set_location_from_child()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare child_loc uuid;
begin
  select location_id into child_loc from public.children where id = new.child_id;
  if child_loc is null then raise exception 'Unknown child'; end if;
  new.location_id := child_loc;
  if new.classroom_id is not null and not exists (
    select 1 from public.classrooms where id = new.classroom_id and location_id = child_loc
  ) then
    raise exception 'Classroom belongs to a different location';
  end if;
  return new;
end $$;

create trigger attendance_location before insert or update on public.attendance_logs
  for each row execute function private.set_location_from_child();
create trigger activities_location before insert or update on public.daily_activities
  for each row execute function private.set_location_from_child();

-- Children: classroom must be in the same location.
create or replace function private.check_child_classroom()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.classroom_id is not null and not exists (
    select 1 from public.classrooms where id = new.classroom_id and location_id = new.location_id
  ) then
    raise exception 'Classroom belongs to a different location';
  end if;
  return new;
end $$;

create trigger children_classroom before insert or update on public.children
  for each row execute function private.check_child_classroom();

-- ============ Row-level security ============
alter table public.locations enable row level security;
alter table public.profiles enable row level security;
alter table public.classrooms enable row level security;
alter table public.children enable row level security;
alter table public.parent_children enable row level security;
alter table public.attendance_logs enable row level security;
alter table public.daily_activities enable row level security;

-- Nobody signed-out can read anything.
revoke all on all tables in schema public from anon;

-- locations
create policy "locations read" on public.locations for select to authenticated
  using (private.is_admin() or id = private.my_location()
         or exists (select 1 from public.children c
                    where c.location_id = locations.id and private.is_parent_of(c.id)));
create policy "locations admin write" on public.locations for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- profiles
create policy "profiles read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_admin()
         or (location_id is not null and private.is_staff_at(location_id)));
create policy "profiles self update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profiles admin write" on public.profiles for all to authenticated
  using (private.is_admin()) with check (private.is_admin());
-- Users may change only their own name: role, location and email are locked.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- classrooms
create policy "classrooms read" on public.classrooms for select to authenticated
  using (private.is_admin() or private.is_staff_at(location_id)
         or exists (select 1 from public.children c
                    where c.classroom_id = classrooms.id and private.is_parent_of(c.id)));
create policy "classrooms write" on public.classrooms for all to authenticated
  using (private.is_admin() or private.is_director_at(location_id))
  with check (private.is_admin() or private.is_director_at(location_id));

-- children
create policy "children read" on public.children for select to authenticated
  using (private.is_admin() or private.is_staff_at(location_id) or private.is_parent_of(id));
create policy "children staff insert" on public.children for insert to authenticated
  with check (private.is_admin() or private.is_staff_at(location_id));
create policy "children staff update" on public.children for update to authenticated
  using (private.is_admin() or private.is_staff_at(location_id))
  with check (private.is_admin() or private.is_staff_at(location_id));
create policy "children delete" on public.children for delete to authenticated
  using (private.is_admin() or private.is_director_at(location_id));

-- parent_children
create policy "links read" on public.parent_children for select to authenticated
  using (parent_id = (select auth.uid()) or private.is_admin()
         or exists (select 1 from public.children c
                    where c.id = parent_children.child_id and private.is_staff_at(c.location_id)));
create policy "links write" on public.parent_children for all to authenticated
  using (private.is_admin() or exists (select 1 from public.children c
         where c.id = parent_children.child_id and private.is_director_at(c.location_id)))
  with check (private.is_admin() or exists (select 1 from public.children c
         where c.id = parent_children.child_id and private.is_director_at(c.location_id)));

-- attendance_logs (no deletes except admin: it's a licensing record)
create policy "attendance read" on public.attendance_logs for select to authenticated
  using (private.is_admin() or private.is_staff_at(location_id) or private.is_parent_of(child_id));
create policy "attendance staff insert" on public.attendance_logs for insert to authenticated
  with check (private.is_admin() or private.is_staff_at(location_id));
create policy "attendance staff update" on public.attendance_logs for update to authenticated
  using (private.is_admin() or private.is_staff_at(location_id))
  with check (private.is_admin() or private.is_staff_at(location_id));
create policy "attendance admin delete" on public.attendance_logs for delete to authenticated
  using (private.is_admin());

-- daily_activities
create policy "activities read" on public.daily_activities for select to authenticated
  using (private.is_admin() or private.is_staff_at(location_id) or private.is_parent_of(child_id));
create policy "activities staff insert" on public.daily_activities for insert to authenticated
  with check ((private.is_admin() or private.is_staff_at(location_id)) and logged_by = (select auth.uid()));
create policy "activities staff update" on public.daily_activities for update to authenticated
  using (private.is_admin() or private.is_staff_at(location_id))
  with check (private.is_admin() or private.is_staff_at(location_id));
create policy "activities delete" on public.daily_activities for delete to authenticated
  using (private.is_admin() or private.is_director_at(location_id));

-- ============ Storage: private child-media bucket ============
-- Path: {location_id}/{child_id}/{filename}. 1 MB cap backs up client-side compression.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('child-media', 'child-media', false, 1048576, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create policy "media staff upload" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'child-media'
    and exists (
      select 1 from public.children c
      where c.id::text = (storage.foldername(name))[2]
        and c.location_id::text = (storage.foldername(name))[1]
        and (private.is_admin() or private.is_staff_at(c.location_id))
    )
  );

create policy "media read" on storage.objects for select to authenticated
  using (
    bucket_id = 'child-media'
    and exists (
      select 1 from public.children c
      where c.id::text = (storage.foldername(name))[2]
        and c.location_id::text = (storage.foldername(name))[1]
        and (private.is_admin() or private.is_staff_at(c.location_id) or private.is_parent_of(c.id))
    )
  );

create policy "media staff delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'child-media'
    and exists (
      select 1 from public.children c
      where c.id::text = (storage.foldername(name))[2]
        and (private.is_admin() or private.is_director_at(c.location_id))
    )
  );
