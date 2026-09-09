-- Run AFTER UPDATE-PREMIUM-2026.sql. Additive; no existing content or accounts removed.
begin;
alter table public.portfolio_items add column if not exists display_section text;
alter table public.products add column if not exists display_section text;
alter table public.products add column if not exists primary_button_label text;
alter table public.products add column if not exists details_button_label text default 'View Details';
alter table public.products add column if not exists show_primary_button boolean not null default true;
alter table public.products add column if not exists show_details_button boolean not null default true;
alter table public.profiles add column if not exists avatar_path text;
-- Append view columns; retain the original catalog contract and hide paid file paths.
create or replace view public.nh_product_catalog with (security_barrier=true) as
select id,slug,title,description,category,cover_url,access,price,external_url,status,sort_order,
case when access='free' then download_url else null end as download_url,
case when access='free' then file_path else null end as file_path,
nullif(to_jsonb(p)->>'published_at','')::timestamptz as published_at,display_section,coalesce((to_jsonb(p)->>'featured')::boolean,false) as featured,
primary_button_label,coalesce(details_button_label,'View Details') as details_button_label,show_primary_button,show_details_button
from public.products p where status='published' and (nullif(to_jsonb(p)->>'published_at','') is null or (to_jsonb(p)->>'published_at')::timestamptz<=now());
create table if not exists public.nh_student_enrollments(user_id uuid not null references auth.users(id) on delete cascade,course_id uuid not null references public.courses(id) on delete cascade,status text not null default 'active' check(status in('active','revoked')),enrolled_at timestamptz not null default now(),primary key(user_id,course_id));
create table if not exists public.nh_student_progress(user_id uuid not null references auth.users(id) on delete cascade,course_id uuid not null references public.courses(id) on delete cascade,lesson_id uuid not null references public.course_lessons(id) on delete cascade,completed boolean not null default false,updated_at timestamptz not null default now(),primary key(user_id,lesson_id));
create table if not exists public.nh_student_notes(user_id uuid not null references auth.users(id) on delete cascade,course_id uuid not null references public.courses(id) on delete cascade,lesson_id uuid not null references public.course_lessons(id) on delete cascade,body text not null default '' check(length(body)<=20000),updated_at timestamptz not null default now(),primary key(user_id,lesson_id));
create index if not exists nh_student_progress_course on public.nh_student_progress(course_id,user_id);
-- Carry existing enrollments forward without changing the legacy rows. Unknown statuses remain revoked.
do $$ begin if to_regclass('public.enrollments') is not null then
 execute $m$insert into public.nh_student_enrollments(user_id,course_id,status,enrolled_at)
 select (j->>'user_id')::uuid,(j->>'course_id')::uuid,case when lower(coalesce(j->>'status','active')) in('active','enrolled','completed') then 'active' else 'revoked' end,coalesce(nullif(j->>'enrolled_at','')::timestamptz,now()) from (select to_jsonb(e) j from public.enrollments e) x
 where exists(select 1 from auth.users u where u.id::text=j->>'user_id') and exists(select 1 from public.courses c where c.id::text=j->>'course_id') on conflict do nothing$m$;
 execute $m$insert into public.nh_student_progress(user_id,course_id,lesson_id,completed)
 select e.user_id,e.course_id,l.id,true from public.enrollments e join public.course_lessons l on l.course_id=e.course_id
 where coalesce((to_jsonb(e)->'progress'->>l.id::text),(to_jsonb(e)->'progress'->>l.slug),'false')='true' on conflict do nothing$m$;
end if;end $$;
create or replace function public.nh_can_learn(p_course uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select public.nh_admin() or exists(select 1 from public.courses c where c.id=p_course and c.status='published' and (nullif(to_jsonb(c)->>'published_at','') is null or (to_jsonb(c)->>'published_at')::timestamptz<=now()) and (c.access='free' or exists(select 1 from public.nh_student_enrollments e where e.course_id=c.id and e.user_id=auth.uid() and e.status='active')));
$$;
revoke all on function public.nh_can_learn(uuid) from public;grant execute on function public.nh_can_learn(uuid) to anon,authenticated;
do $$ declare t text;begin foreach t in array array['nh_student_enrollments','nh_student_progress','nh_student_notes'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);
 execute format('drop policy if exists nh_student_read on public.%I',t);execute format('create policy nh_student_read on public.%I for select to authenticated using(user_id=auth.uid() or public.nh_admin())',t);
end loop;end $$;
create or replace function public.nh_join_course(p_course uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin
 if auth.uid() is null then raise exception 'Sign in to save enrollment';end if;
 if not public.nh_can_learn(p_course) then raise exception 'This course requires access from the administrator';end if;
 if exists(select 1 from public.nh_student_enrollments where user_id=auth.uid() and course_id=p_course and status='revoked') then raise exception 'Course access has been revoked. Contact the administrator';end if;
 insert into public.nh_student_enrollments(user_id,course_id) values(auth.uid(),p_course) on conflict do nothing;
end $$;
create or replace function public.nh_set_progress(p_course uuid,p_lesson uuid,p_done boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin
 if auth.uid() is null or not public.nh_can_learn(p_course) or not exists(select 1 from public.nh_student_enrollments where user_id=auth.uid() and course_id=p_course and status='active') then raise exception 'Active enrollment required';end if;
 if not exists(select 1 from public.course_lessons where id=p_lesson and course_id=p_course) then raise exception 'Lesson does not belong to this course';end if;
 insert into public.nh_student_progress(user_id,course_id,lesson_id,completed) values(auth.uid(),p_course,p_lesson,p_done) on conflict(user_id,lesson_id) do update set completed=excluded.completed,updated_at=now();
end $$;
create or replace function public.nh_save_note(p_course uuid,p_lesson uuid,p_body text) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin
 if auth.uid() is null or not public.nh_can_learn(p_course) or not exists(select 1 from public.nh_student_enrollments where user_id=auth.uid() and course_id=p_course and status='active') then raise exception 'Active enrollment required';end if;
 if length(p_body)>20000 or not exists(select 1 from public.course_lessons where id=p_lesson and course_id=p_course) then raise exception 'Invalid lesson or note length';end if;
 insert into public.nh_student_notes(user_id,course_id,lesson_id,body) values(auth.uid(),p_course,p_lesson,p_body) on conflict(user_id,lesson_id) do update set body=excluded.body,updated_at=now();
end $$;
create or replace function public.nh_admin_enrollment(p_user uuid,p_course uuid,p_status text,p_reset boolean default false) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin
 if not public.nh_admin() then raise exception 'Admin access required';end if;
 if p_status not in('active','revoked') then raise exception 'Invalid access status';end if;
 insert into public.nh_student_enrollments(user_id,course_id,status) values(p_user,p_course,p_status) on conflict(user_id,course_id) do update set status=excluded.status;
 if p_reset then delete from public.nh_student_progress where user_id=p_user and course_id=p_course;end if;
end $$;
create or replace function public.nh_update_profile(p_name text,p_avatar text default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin
 if auth.uid() is null then raise exception 'Sign in required';end if;
 if length(p_name)>120 or (p_avatar is not null and (split_part(p_avatar,'/',1)<>auth.uid()::text or p_avatar like '%..%')) then raise exception 'Invalid profile';end if;
 update public.profiles set full_name=p_name,avatar_path=p_avatar where id=auth.uid();if not found then raise exception 'Profile not found. Contact the administrator';end if;
end $$;
create or replace function public.nh_admin_student_directory() returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$declare result jsonb;begin
 if not public.nh_admin() then raise exception 'Admin access required';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'full_name',p.full_name,'role',p.role,'avatar_path',p.avatar_path,'email',u.email,'created_at',u.created_at,'last_activity',u.last_sign_in_at,'courses_enrolled',(select count(*) from public.nh_student_enrollments e where e.user_id=p.id and e.status='active')) order by u.created_at desc),'[]') into result from public.profiles p join auth.users u on u.id=p.id;return result;
end $$;
do $$declare f text;begin foreach f in array array['nh_join_course(uuid)','nh_set_progress(uuid,uuid,boolean)','nh_save_note(uuid,uuid,text)','nh_admin_enrollment(uuid,uuid,text,boolean)','nh_update_profile(text,text)','nh_admin_student_directory()'] loop
 execute 'revoke all on function public.'||f||' from public';execute 'grant execute on function public.'||f||' to authenticated';end loop;
 if to_regclass('public.admin_user_directory') is not null then execute 'revoke all on public.admin_user_directory from anon,authenticated';end if;
end $$;
drop policy if exists nh_lesson_content_guard on public.course_lesson_content;
create policy nh_lesson_content_guard on public.course_lesson_content as restrictive for select to anon,authenticated using(public.nh_admin() or exists(select 1 from public.course_lessons l where l.id=lesson_id and public.nh_can_learn(l.course_id)));
drop policy if exists nh_entitled_lesson_read on public.course_lesson_content;
create policy nh_entitled_lesson_read on public.course_lesson_content for select to anon,authenticated using(exists(select 1 from public.course_lessons l where l.id=lesson_id and public.nh_can_learn(l.course_id)));
-- Cap permissive legacy profile mutations; role trigger still blocks self elevation.
drop policy if exists nh_profile_write_guard on public.profiles;
create policy nh_profile_write_guard on public.profiles as restrictive for update to authenticated using(id=auth.uid() or public.nh_admin()) with check(id=auth.uid() or public.nh_admin());
drop policy if exists nh_profile_insert_guard on public.profiles;
create policy nh_profile_insert_guard on public.profiles as restrictive for insert to anon,authenticated with check(public.nh_admin());
drop policy if exists nh_profile_delete_guard on public.profiles;
create policy nh_profile_delete_guard on public.profiles as restrictive for delete to anon,authenticated using(public.nh_admin());
drop policy if exists nh_profile_own_read on public.profiles;
create policy nh_profile_own_read on public.profiles for select to authenticated using(id=auth.uid() or public.nh_admin());
drop policy if exists nh_profile_admin_update on public.profiles;
create policy nh_profile_admin_update on public.profiles for update to authenticated using(public.nh_admin()) with check(public.nh_admin());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('avatars','avatars',false,5242880,array['image/png','image/jpeg','image/webp']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists nh_avatar_read on storage.objects;
create policy nh_avatar_read on storage.objects for select to authenticated using(bucket_id='avatars' and (split_part(name,'/',1)=auth.uid()::text or public.nh_admin()));
drop policy if exists nh_avatar_insert on storage.objects;
create policy nh_avatar_insert on storage.objects for insert to authenticated with check(bucket_id='avatars' and split_part(name,'/',1)=auth.uid()::text);
drop policy if exists nh_avatar_delete on storage.objects;
create policy nh_avatar_delete on storage.objects for delete to authenticated using(bucket_id='avatars' and (split_part(name,'/',1)=auth.uid()::text or public.nh_admin()));
-- A restrictive boundary prevents broad legacy storage policies exposing other users' avatars.
drop policy if exists nh_avatar_guard on storage.objects;
create policy nh_avatar_guard on storage.objects as restrictive for all to anon,authenticated using(bucket_id<>'avatars' or split_part(name,'/',1)=auth.uid()::text or public.nh_admin()) with check(bucket_id<>'avatars' or split_part(name,'/',1)=auth.uid()::text);
-- Auth invitation finalization is callable only with a server-side service role.
create or replace function public.nh_finish_invitation(p_user uuid,p_name text,p_role text,p_email text) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin
 if auth.role() is distinct from 'service_role' then raise exception 'Server access required';end if;
 if p_role not in('admin','editor','student','member') or not exists(select 1 from auth.users where id=p_user) then raise exception 'Invalid invited account';end if;
 update public.profiles set full_name=p_name,role=(jsonb_populate_record(null::public.profiles,jsonb_build_object('role',p_role))).role where id=p_user;
 if not found then
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='email') then
   execute 'insert into public.profiles(id,full_name,role,email) select id,full_name,role,email from jsonb_populate_record(null::public.profiles,$1)' using jsonb_build_object('id',p_user,'full_name',p_name,'role',p_role,'email',p_email);
  else insert into public.profiles(id,full_name,role) select id,full_name,role from jsonb_populate_record(null::public.profiles,jsonb_build_object('id',p_user,'full_name',p_name,'role',p_role));end if;
 end if;
end $$;
revoke all on function public.nh_finish_invitation(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.nh_finish_invitation(uuid,text,text,text) to service_role;
-- Legacy student rows remain intact and visible only to their owner or an administrator.
do $$begin if to_regclass('public.enrollments') is not null then
 alter table public.enrollments enable row level security;
 drop policy if exists nh_legacy_enrollment_guard on public.enrollments;
 create policy nh_legacy_enrollment_guard on public.enrollments as restrictive for select to anon,authenticated using(user_id=auth.uid() or public.nh_admin());
 drop policy if exists nh_legacy_enrollment_admin_read on public.enrollments;
 create policy nh_legacy_enrollment_admin_read on public.enrollments for select to authenticated using(public.nh_admin());
end if;end $$;

create or replace function public.nh_delete_curriculum(p_type text,p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin
 if not public.nh_admin() then raise exception 'Admin access required';end if;
 if p_type='module' then
  delete from public.course_lesson_content where lesson_id in(select id from public.course_lessons where module_id=p_id);
  delete from public.course_lessons where module_id=p_id;delete from public.course_modules where id=p_id;
 elsif p_type='lesson' then delete from public.course_lesson_content where lesson_id=p_id;delete from public.course_lessons where id=p_id;
 else raise exception 'Invalid curriculum type';end if;
end $$;
revoke all on function public.nh_delete_curriculum(text,uuid) from public;grant execute on function public.nh_delete_curriculum(text,uuid) to authenticated;
create or replace function public.nh_admin_export_visits(p_offset integer default 0) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$declare result jsonb;begin
 if not public.nh_admin() then raise exception 'Admin access required';end if;
 if p_offset<0 then raise exception 'Invalid offset';end if;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select * from public.site_visits order by id limit 500 offset p_offset)x;return result;
end $$;
revoke all on function public.nh_admin_export_visits(integer) from public;grant execute on function public.nh_admin_export_visits(integer) to authenticated;
notify pgrst,'reload schema';
commit;
