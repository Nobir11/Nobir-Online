-- Run after SETUP-NEW-VERSION.sql in the SAME existing Supabase project.
-- Additive: no existing content rows, auth accounts or storage objects are deleted.
begin;
create or replace function public.nh_admin()
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;
revoke all on function public.nh_admin() from public;
grant execute on function public.nh_admin() to anon,authenticated;

alter table public.courses add column if not exists cover_url text;
alter table public.courses add column if not exists learn jsonb not null default '[]';
alter table public.courses add column if not exists audience jsonb not null default '[]';
alter table public.courses add column if not exists outcomes jsonb not null default '[]';
alter table public.courses add column if not exists resources jsonb not null default '[]';

-- Restrictive policies cap existing permissive policies without dropping them.
-- Admin-only writes to CMS tables. Existing permitted public published reads continue.
do $$ declare t text; command text; begin
 foreach t in array array['blogs','products','courses','course_modules','course_lessons','course_lesson_content','portfolio_items','portfolio_assets','landing_pages','nv_site_settings','media_assets'] loop
  if to_regclass('public.'||t) is null then raise exception 'Missing base table %. Complete original platform setup first.',t;end if;
  execute format('alter table public.%I enable row level security',t);
  foreach command in array array['insert','update','delete'] loop
   execute format('drop policy if exists nh_guard_%s on public.%I',command,t);
   if command='insert' then
    execute format('create policy nh_guard_insert on public.%I as restrictive for insert to anon,authenticated with check(public.nh_admin())',t);
   elsif command='update' then
    execute format('create policy nh_guard_update on public.%I as restrictive for update to anon,authenticated using(public.nh_admin()) with check(public.nh_admin())',t);
   else
    execute format('create policy nh_guard_delete on public.%I as restrictive for delete to anon,authenticated using(public.nh_admin())',t);
   end if;
  end loop;
  execute format('drop policy if exists nh_admin_manage on public.%I',t);
  execute format('create policy nh_admin_manage on public.%I for all to authenticated using(public.nh_admin()) with check(public.nh_admin())',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
 foreach t in array array['blogs','products','courses','portfolio_items','landing_pages'] loop
  execute format('drop policy if exists nh_published_read_guard on public.%I',t);
  execute format($policy$create policy nh_published_read_guard on public.%I as restrictive for select to anon,authenticated using(public.nh_admin() or (status='published' and (nullif(to_jsonb(%I)->>'published_at','') is null or (to_jsonb(%I)->>'published_at')::timestamptz<=now())))$policy$,t,t,t);
 end loop;
end $$;

-- Paid product file paths never appear in the public catalog API.
-- Fulfillment remains on the owner's existing external checkout.
drop policy if exists nh_product_file_read_guard on public.products;
create policy nh_product_file_read_guard on public.products as restrictive for select to anon,authenticated using(public.nh_admin() or access='free');
create or replace view public.nh_product_catalog with (security_barrier=true) as
select id,slug,title,description,category,cover_url,access,price,external_url,status,sort_order,
case when access='free' then download_url else null end as download_url,
case when access='free' then file_path else null end as file_path,
nullif(to_jsonb(p)->>'published_at','')::timestamptz as published_at
from public.products p where status='published' and (nullif(to_jsonb(p)->>'published_at','') is null or (to_jsonb(p)->>'published_at')::timestamptz<=now());
revoke all on public.nh_product_catalog from public;
grant select on public.nh_product_catalog to anon,authenticated;

-- A public site setting contains only public URLs and the refresh revision.
drop policy if exists nh_setting_read_guard on public.nv_site_settings;
create policy nh_setting_read_guard on public.nv_site_settings as restrictive for select to anon,authenticated using(public.nh_admin() or key in ('resume','public_revision'));
drop policy if exists nh_public_revision on public.nv_site_settings;
create policy nh_public_revision on public.nv_site_settings for select to anon,authenticated using(key='public_revision');
insert into public.nv_site_settings(key,value) values('public_revision',jsonb_build_object('revision',gen_random_uuid()::text)) on conflict(key) do nothing;
create or replace function public.nh_refresh_public()
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare v text:=gen_random_uuid()::text;
begin
 if not public.nh_admin() then raise exception 'Admin access required';end if;
 insert into public.nv_site_settings(key,value) values('public_revision',jsonb_build_object('revision',v)) on conflict(key) do update set value=excluded.value;
 return v;
end $$;
revoke all on function public.nh_refresh_public() from public;
grant execute on function public.nh_refresh_public() to authenticated;

-- Atomic content deletion: database children first, no Storage files deleted.
create or replace function public.nh_delete_content(p_table text,p_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare deleted integer;
begin
 if not public.nh_admin() then raise exception 'Admin access required';end if;
 if p_table not in ('blogs','portfolio_items','courses','products','landing_pages') then raise exception 'Unsupported content type';end if;
 if p_table='courses' then
  delete from public.course_lesson_content where lesson_id in(select id from public.course_lessons where course_id=p_id);
  delete from public.course_lessons where course_id=p_id;
  delete from public.course_modules where course_id=p_id;
  if to_regclass('public.enrollments') is not null then execute 'delete from public.enrollments where course_id=$1' using p_id;end if;
 elsif p_table='portfolio_items' then delete from public.portfolio_assets where portfolio_id=p_id;
 end if;
 execute format('delete from public.%I where id=$1',p_table) using p_id;
 get diagnostics deleted=row_count;
 if deleted<>1 then raise exception 'Item not found or already deleted';end if;
 return true;
end $$;
revoke all on function public.nh_delete_content(text,uuid) from public;
grant execute on function public.nh_delete_content(text,uuid) to authenticated;

-- Prevent self-assignment of admin privilege even if a legacy profile write policy is too broad.
create or replace function public.nh_guard_profile_role()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if current_setting('request.jwt.claim.role',true)='service_role' or auth.role()='service_role' or coalesce(auth.role(),'')='' then return new;end if;
 if not public.nh_admin() then
  if tg_op='INSERT' and new.role='admin' then raise exception 'Only admins can assign admin access';end if;
  if tg_op='UPDATE' and (new.role is distinct from old.role or new.id is distinct from old.id) then raise exception 'Only admins can change profile identity or role';end if;
 end if;
 return new;
end $$;
drop trigger if exists nh_profile_role_guard on public.profiles;
create trigger nh_profile_role_guard before insert or update on public.profiles for each row execute function public.nh_guard_profile_role();
alter table public.profiles enable row level security;
drop policy if exists nh_profiles_read_guard on public.profiles;
create policy nh_profiles_read_guard on public.profiles as restrictive for select to anon,authenticated using(public.nh_admin() or id=auth.uid());
alter table public.leads enable row level security;
drop policy if exists nh_leads_read_guard on public.leads;
create policy nh_leads_read_guard on public.leads as restrictive for select to anon,authenticated using(public.nh_admin());
drop policy if exists nh_leads_update_guard on public.leads;
create policy nh_leads_update_guard on public.leads as restrictive for update to anon,authenticated using(public.nh_admin()) with check(public.nh_admin());
drop policy if exists nh_leads_delete_guard on public.leads;
create policy nh_leads_delete_guard on public.leads as restrictive for delete to anon,authenticated using(public.nh_admin());

-- A course's lesson content is public only when the course is published and free.
-- The supplied platform has no verified paid-course entitlement/payment backend.
-- Paid courses use an inquiry CTA until such a backend is configured.
drop policy if exists nh_lesson_content_guard on public.course_lesson_content;
create policy nh_lesson_content_guard on public.course_lesson_content as restrictive for select to anon,authenticated
using(public.nh_admin() or exists(select 1 from public.course_lessons l join public.courses c on c.id=l.course_id where l.id=lesson_id and c.status='published' and c.access='free'));
drop policy if exists nh_modules_read_guard on public.course_modules;
create policy nh_modules_read_guard on public.course_modules as restrictive for select to anon,authenticated using(public.nh_admin() or exists(select 1 from public.courses c where c.id=course_id and c.status='published'));
drop policy if exists nh_lessons_read_guard on public.course_lessons;
create policy nh_lessons_read_guard on public.course_lessons as restrictive for select to anon,authenticated using(public.nh_admin() or exists(select 1 from public.courses c where c.id=course_id and c.status='published'));
drop policy if exists nh_portfolio_assets_read_guard on public.portfolio_assets;
create policy nh_portfolio_assets_read_guard on public.portfolio_assets as restrictive for select to anon,authenticated using(public.nh_admin() or exists(select 1 from public.portfolio_items p where p.id=portfolio_id and p.status='published' and (p.published_at is null or p.published_at<=now())));
drop policy if exists nh_media_metadata_guard on public.media_assets;
create policy nh_media_metadata_guard on public.media_assets as restrictive for select to anon,authenticated using(public.nh_admin());

-- Source ZIPs remain private. Permit rollback of an incomplete upload.
drop policy if exists nh_landing_source_read_guard on storage.objects;
create policy nh_landing_source_read_guard on storage.objects as restrictive for select to anon,authenticated using(bucket_id<>'landing-sources' or public.nh_admin());
drop policy if exists nh_admin_landing_delete on storage.objects;
create policy nh_admin_landing_delete on storage.objects for delete to authenticated using(bucket_id in('landing-assets','landing-sources') and public.nh_admin());
do $$ declare op text;begin
 foreach op in array array['insert','update','delete'] loop
  execute format('drop policy if exists nh_storage_%s_guard on storage.objects',op);
  if op='insert' then execute 'create policy nh_storage_insert_guard on storage.objects as restrictive for insert to anon,authenticated with check(bucket_id not in (''uploads'',''landing-assets'',''landing-sources'') or public.nh_admin())';
  elsif op='update' then execute 'create policy nh_storage_update_guard on storage.objects as restrictive for update to anon,authenticated using(bucket_id not in (''uploads'',''landing-assets'',''landing-sources'') or public.nh_admin()) with check(bucket_id not in (''uploads'',''landing-assets'',''landing-sources'') or public.nh_admin())';
  else execute 'create policy nh_storage_delete_guard on storage.objects as restrictive for delete to anon,authenticated using(bucket_id not in (''uploads'',''landing-assets'',''landing-sources'') or public.nh_admin())';end if;
 end loop;
end $$;
-- Media deletion checks every known content field, including rich text and lesson JSON.
create or replace function public.nh_media_references(p_url text,p_path text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare t text; n bigint; result jsonb:='{}';
begin
 if not public.nh_admin() then raise exception 'Admin access required';end if;
 if nullif(p_url,'') is null or nullif(p_path,'') is null then raise exception 'File reference required';end if;
 foreach t in array array['blogs','products','courses','course_modules','course_lessons','course_lesson_content','portfolio_items','portfolio_assets','landing_pages','nv_site_settings'] loop
  execute format('select count(*) from public.%I x where position($1 in to_jsonb(x)::text)>0 or position($2 in to_jsonb(x)::text)>0',t) into n using p_url,p_path;
  if n>0 then result:=result||jsonb_build_object(t,n);end if;
 end loop;
 return result;
end $$;
revoke all on function public.nh_media_references(text,text) from public;
grant execute on function public.nh_media_references(text,text) to authenticated;
create or replace function public.nh_content_changed()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into public.nv_site_settings(key,value) values('public_revision',jsonb_build_object('revision',gen_random_uuid()::text)) on conflict(key) do update set value=excluded.value;
 return null;
end $$;
do $$ declare t text; begin
 foreach t in array array['blogs','products','courses','course_modules','course_lessons','course_lesson_content','portfolio_items','portfolio_assets','landing_pages'] loop
  execute format('drop trigger if exists nh_public_content_changed on public.%I',t);
  execute format('create trigger nh_public_content_changed after insert or update or delete on public.%I for each statement execute function public.nh_content_changed()',t);
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
