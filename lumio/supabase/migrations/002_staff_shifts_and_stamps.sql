-- Phase 3: who is in which room (for live ratios), and tamper-proof attendance stamps.

create table public.staff_shifts (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  classroom_id uuid not null references public.classrooms(id) on delete cascade,
  profile_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  date date not null default (now() at time zone 'America/Toronto')::date,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index on public.staff_shifts (classroom_id, date);
create index on public.staff_shifts (profile_id, date);
-- One open shift per person at a time.
create unique index staff_shifts_one_open on public.staff_shifts (profile_id) where ended_at is null;

-- Location always comes from the classroom.
create or replace function private.set_location_from_classroom()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  select location_id into new.location_id from public.classrooms where id = new.classroom_id;
  if new.location_id is null then raise exception 'Unknown classroom'; end if;
  return new;
end $$;

create trigger staff_shifts_location before insert or update on public.staff_shifts
  for each row execute function private.set_location_from_classroom();

alter table public.staff_shifts enable row level security;
revoke all on public.staff_shifts from anon;

create policy "shifts read" on public.staff_shifts for select to authenticated
  using (private.is_admin() or private.is_staff_at(location_id));
create policy "shifts own insert" on public.staff_shifts for insert to authenticated
  with check (profile_id = (select auth.uid()) and (private.is_admin() or private.is_staff_at(location_id)));
create policy "shifts own update" on public.staff_shifts for update to authenticated
  using (profile_id = (select auth.uid()) or private.is_admin() or private.is_director_at(location_id))
  with check (private.is_admin() or private.is_staff_at(location_id));

-- Attendance: whoever sets a check-in/out time is recorded as the person who did it,
-- even if someone calls the API directly with a different id.
create or replace function private.stamp_attendance_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return new; end if; -- service/admin scripts
  if tg_op = 'INSERT' then
    if new.check_in_at is not null then new.checked_in_by := uid; end if;
    if new.check_out_at is not null then new.checked_out_by := uid; end if;
  else
    if new.check_in_at is distinct from old.check_in_at then new.checked_in_by := uid; end if;
    if new.check_out_at is distinct from old.check_out_at then new.checked_out_by := uid; end if;
  end if;
  return new;
end $$;

create trigger attendance_stamp before insert or update on public.attendance_logs
  for each row execute function private.stamp_attendance_user();
