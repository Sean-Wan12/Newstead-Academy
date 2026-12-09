-- Lumio seed: FAKE test data only. Run scripts/remove_test_data.sql before real children are added.
-- Test password is in supabase/TEST_ACCOUNTS.local.md (keep that file private).
begin;
insert into public.locations (id,name,address) values ('11111111-1111-4111-8111-000000000001','Newstead Richmond Hill','Test address'),('11111111-1111-4111-8111-000000000002','Newstead Markham','Test address');
insert into public.classrooms (id,location_id,name,age_group,max_ratio) values
('22222222-2222-4222-8222-000000000001','11111111-1111-4111-8111-000000000001','Toddler 1','Toddler',5),
('22222222-2222-4222-8222-000000000002','11111111-1111-4111-8111-000000000001','Preschool 1','Preschool',8),
('22222222-2222-4222-8222-000000000003','11111111-1111-4111-8111-000000000001','Kindergarten 1','Kindergarten',13),
('22222222-2222-4222-8222-000000000004','11111111-1111-4111-8111-000000000002','Infant 1','Infant',3),
('22222222-2222-4222-8222-000000000005','11111111-1111-4111-8111-000000000002','Toddler 1','Toddler',5),
('22222222-2222-4222-8222-000000000006','11111111-1111-4111-8111-000000000002','Preschool 1','Preschool',8);
insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
values ('00000000-0000-0000-0000-000000000000','33333333-3333-4333-8333-000000000001','authenticated','authenticated','admin@lumio.test',extensions.crypt('CHANGE_ME_TEST_PASSWORD',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Test Admin"}',now(),now(),'','','','');
insert into auth.identities (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
values ('33333333-3333-4333-8333-000000000001','33333333-3333-4333-8333-000000000001','{"sub":"33333333-3333-4333-8333-000000000001","email":"admin@lumio.test","email_verified":true}','email',now(),now(),now());
update public.profiles set role='admin', location_id=null, full_name='Test Admin' where id='33333333-3333-4333-8333-000000000001';
insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
values ('00000000-0000-0000-0000-000000000000','33333333-3333-4333-8333-000000000002','authenticated','authenticated','teacher1@lumio.test',extensions.crypt('CHANGE_ME_TEST_PASSWORD',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Test Teacher RH"}',now(),now(),'','','','');
insert into auth.identities (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
values ('33333333-3333-4333-8333-000000000002','33333333-3333-4333-8333-000000000002','{"sub":"33333333-3333-4333-8333-000000000002","email":"teacher1@lumio.test","email_verified":true}','email',now(),now(),now());
update public.profiles set role='teacher', location_id='11111111-1111-4111-8111-000000000001', full_name='Test Teacher RH' where id='33333333-3333-4333-8333-000000000002';
insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
values ('00000000-0000-0000-0000-000000000000','33333333-3333-4333-8333-000000000003','authenticated','authenticated','teacher2@lumio.test',extensions.crypt('CHANGE_ME_TEST_PASSWORD',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Test Teacher MK"}',now(),now(),'','','','');
insert into auth.identities (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
values ('33333333-3333-4333-8333-000000000003','33333333-3333-4333-8333-000000000003','{"sub":"33333333-3333-4333-8333-000000000003","email":"teacher2@lumio.test","email_verified":true}','email',now(),now(),now());
update public.profiles set role='teacher', location_id='11111111-1111-4111-8111-000000000002', full_name='Test Teacher MK' where id='33333333-3333-4333-8333-000000000003';
insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
values ('00000000-0000-0000-0000-000000000000','33333333-3333-4333-8333-000000000004','authenticated','authenticated','parent1@lumio.test',extensions.crypt('CHANGE_ME_TEST_PASSWORD',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Test Parent A"}',now(),now(),'','','','');
insert into auth.identities (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
values ('33333333-3333-4333-8333-000000000004','33333333-3333-4333-8333-000000000004','{"sub":"33333333-3333-4333-8333-000000000004","email":"parent1@lumio.test","email_verified":true}','email',now(),now(),now());
update public.profiles set role='parent', location_id='11111111-1111-4111-8111-000000000001', full_name='Test Parent A' where id='33333333-3333-4333-8333-000000000004';
insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
values ('00000000-0000-0000-0000-000000000000','33333333-3333-4333-8333-000000000005','authenticated','authenticated','parent2@lumio.test',extensions.crypt('CHANGE_ME_TEST_PASSWORD',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Test Parent B"}',now(),now(),'','','','');
insert into auth.identities (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
values ('33333333-3333-4333-8333-000000000005','33333333-3333-4333-8333-000000000005','{"sub":"33333333-3333-4333-8333-000000000005","email":"parent2@lumio.test","email_verified":true}','email',now(),now(),now());
update public.profiles set role='parent', location_id='11111111-1111-4111-8111-000000000002', full_name='Test Parent B' where id='33333333-3333-4333-8333-000000000005';
insert into public.children (id,location_id,classroom_id,first_name,last_name,dob,allergies) values
('44444444-4444-4444-8444-000000000001','11111111-1111-4111-8111-000000000001','22222222-2222-4222-8222-000000000001','Ava','Sample',(current_date - interval '20 months')::date,'Peanuts'),
('44444444-4444-4444-8444-000000000002','11111111-1111-4111-8111-000000000001','22222222-2222-4222-8222-000000000001','Leo','Sample',(current_date - interval '24 months')::date,null),
('44444444-4444-4444-8444-000000000003','11111111-1111-4111-8111-000000000001','22222222-2222-4222-8222-000000000002','Mia','Sample',(current_date - interval '36 months')::date,null),
('44444444-4444-4444-8444-000000000004','11111111-1111-4111-8111-000000000001','22222222-2222-4222-8222-000000000002','Noah','Sample',(current_date - interval '42 months')::date,'Dairy'),
('44444444-4444-4444-8444-000000000005','11111111-1111-4111-8111-000000000001','22222222-2222-4222-8222-000000000003','Zoe','Sample',(current_date - interval '52 months')::date,null),
('44444444-4444-4444-8444-000000000006','11111111-1111-4111-8111-000000000002','22222222-2222-4222-8222-000000000004','Eli','Sample',(current_date - interval '10 months')::date,null),
('44444444-4444-4444-8444-000000000007','11111111-1111-4111-8111-000000000002','22222222-2222-4222-8222-000000000004','Ivy','Sample',(current_date - interval '14 months')::date,'Eggs'),
('44444444-4444-4444-8444-000000000008','11111111-1111-4111-8111-000000000002','22222222-2222-4222-8222-000000000005','Sam','Sample',(current_date - interval '22 months')::date,null),
('44444444-4444-4444-8444-000000000009','11111111-1111-4111-8111-000000000002','22222222-2222-4222-8222-000000000006','Ruby','Sample',(current_date - interval '34 months')::date,null),
('44444444-4444-4444-8444-000000000010','11111111-1111-4111-8111-000000000002','22222222-2222-4222-8222-000000000006','Max','Sample',(current_date - interval '44 months')::date,null);
insert into public.parent_children (parent_id,child_id,relationship) values ('33333333-3333-4333-8333-000000000004','44444444-4444-4444-8444-000000000001','Mother'),('33333333-3333-4333-8333-000000000004','44444444-4444-4444-8444-000000000003','Mother'),('33333333-3333-4333-8333-000000000005','44444444-4444-4444-8444-000000000008','Father');
commit;
