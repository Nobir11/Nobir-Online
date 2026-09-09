-- Publishing update. Run once after the existing v2 setup.
-- Re-runnable transaction. No content, accounts, files or analytics rows are deleted.
begin;
do $$begin
 if to_regclass('public.products') is null or to_regclass('public.portfolio_items') is null or to_regclass('public.profiles') is null then
  raise exception 'Existing site tables are missing. Complete the original site setup before this update.';
 end if;
end $$;
alter table public.portfolio_items add column if not exists display_section text;
alter table public.portfolio_items add column if not exists nh_details jsonb not null default '{}'::jsonb;
alter table public.products add column if not exists display_section text;
alter table public.products add column if not exists nh_details jsonb not null default '{}'::jsonb;
alter table public.products add column if not exists primary_button_label text;
alter table public.products add column if not exists details_button_label text default 'View Details';
alter table public.products add column if not exists show_primary_button boolean not null default true;
alter table public.products add column if not exists show_details_button boolean not null default true;
-- Keep the v2 view's existing column order and paid-file protection. Append new fields.
create or replace view public.nh_product_catalog with (security_barrier=true) as
select id,slug,title,description,category,cover_url,access,price,external_url,status,sort_order,
case when access='free' then download_url else null end as download_url,
case when access='free' then file_path else null end as file_path,
nullif(to_jsonb(p)->>'published_at','')::timestamptz as published_at,display_section,
coalesce((to_jsonb(p)->>'featured')::boolean,false) as featured,
primary_button_label,coalesce(details_button_label,'View Details') as details_button_label,show_primary_button,show_details_button,
nh_details,nullif(to_jsonb(p)->>'original_price','')::numeric as original_price
from public.products p where status='published' and (nullif(to_jsonb(p)->>'published_at','') is null or (to_jsonb(p)->>'published_at')::timestamptz<=now());
grant select on public.nh_product_catalog to anon,authenticated;
-- Separate helper avoids a dependency on the previously missing nh_admin() function.
create or replace function public.nh_publishing_editor() returns boolean
language sql stable security definer set search_path=public,pg_temp
as $$select exists(select 1 from public.profiles where id=auth.uid() and role::text in('admin','editor'));$$;
revoke all on function public.nh_publishing_editor() from public;
grant execute on function public.nh_publishing_editor() to anon,authenticated;
create table if not exists public.nh_testimonials(
 id uuid primary key default gen_random_uuid(),
 client_name text not null,
 client_role text,quote text,image_url text,image_alt text,avatar_url text,source_url text,
 rating integer check(rating between 1 and 5),
 status text not null default 'draft' check(status in('draft','published','archived')),
 sort_order integer not null default 0,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.nh_testimonials enable row level security;
grant select on public.nh_testimonials to anon,authenticated;
grant insert,update on public.nh_testimonials to authenticated;
drop policy if exists nh_testimonials_read on public.nh_testimonials;
create policy nh_testimonials_read on public.nh_testimonials for select to anon,authenticated using(status='published' or public.nh_publishing_editor());
drop policy if exists nh_testimonials_insert on public.nh_testimonials;
create policy nh_testimonials_insert on public.nh_testimonials for insert to authenticated with check(public.nh_publishing_editor());
drop policy if exists nh_testimonials_update on public.nh_testimonials;
create policy nh_testimonials_update on public.nh_testimonials for update to authenticated using(public.nh_publishing_editor()) with check(public.nh_publishing_editor());
create index if not exists nh_testimonials_status_order on public.nh_testimonials(status,sort_order,id);
create index if not exists nh_blogs_public_slug on public.blogs(status,slug);
notify pgrst,'reload schema';
commit;
