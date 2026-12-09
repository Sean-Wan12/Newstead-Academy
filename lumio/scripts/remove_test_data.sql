-- Removes ALL seed/test data. Run in the Supabase SQL editor before adding real children.
begin;
delete from public.daily_activities where child_id::text like '44444444-%';
delete from public.attendance_logs where child_id::text like '44444444-%';
delete from public.parent_children where child_id::text like '44444444-%';
delete from public.children where id::text like '44444444-%';
delete from auth.users where email like '%@lumio.test';
delete from public.classrooms where id::text like '22222222-%';
delete from public.locations where id::text like '11111111-%';
commit;
