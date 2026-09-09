-- NEW VERSION: one-time, repeatable setup for the existing Supabase project.
-- No existing blog, course, product, lead, profile or media rows are deleted.
-- Keeps existing portfolio rows; adds Landing Pages and consented visitor analytics.
begin;
-- Nobir Hossen portfolio CMS
-- Additive migration: creates new objects only and does not alter existing content tables.

-- gen_random_uuid() is built into the PostgreSQL version used by Supabase.

create table if not exists public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  short_description text,
  content text,
  category text,
  media_type text not null default 'case_study' check (media_type in ('case_study','image','pdf','video','youtube','external')),
  cover_url text,
  file_url text,
  external_url text,
  youtube_url text,
  client_label text,
  platform text,
  year integer check (year is null or (year >= 2000 and year <= 2100)),
  tags text[] not null default '{}',
  metrics jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  featured boolean not null default false,
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portfolio_assets (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.portfolio_items(id) on delete cascade,
  asset_type text not null default 'image' check (asset_type in ('image','video','pdf')),
  file_url text not null,
  thumbnail_url text,
  caption text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists portfolio_items_public_idx on public.portfolio_items (status, published_at desc, sort_order asc);
create index if not exists portfolio_items_category_idx on public.portfolio_items (category);
create index if not exists portfolio_assets_item_idx on public.portfolio_assets (portfolio_id, sort_order asc);

create or replace function public.nv_portfolio_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists portfolio_items_set_updated_at on public.portfolio_items;
create trigger portfolio_items_set_updated_at
before update on public.portfolio_items
for each row execute function public.nv_portfolio_updated_at();

alter table public.portfolio_items enable row level security;
alter table public.portfolio_assets enable row level security;

drop policy if exists "Public reads published portfolio items" on public.portfolio_items;
create policy "Public reads published portfolio items"
on public.portfolio_items for select
to anon, authenticated
using (status = 'published' and (published_at is null or published_at <= now()));

drop policy if exists "Public reads assets for published portfolio" on public.portfolio_assets;
create policy "Public reads assets for published portfolio"
on public.portfolio_assets for select
to anon, authenticated
using (exists (
  select 1 from public.portfolio_items item
  where item.id = portfolio_assets.portfolio_id
    and item.status = 'published'
    and (item.published_at is null or item.published_at <= now())
));

drop policy if exists "Admins manage portfolio items" on public.portfolio_items;
create policy "Admins manage portfolio items"
on public.portfolio_items for all
to authenticated
using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Admins manage portfolio assets" on public.portfolio_assets;
create policy "Admins manage portfolio assets"
on public.portfolio_assets for all
to authenticated
using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

grant select on public.portfolio_items, public.portfolio_assets to anon;
grant select, insert, update, delete on public.portfolio_items, public.portfolio_assets to authenticated;

comment on table public.portfolio_items is 'Portfolio and case study records managed from the admin dashboard.';
comment on table public.portfolio_assets is 'Supplementary screenshots, PDFs and videos for portfolio records.';

-- New Version 2026-09-05. Run AFTER work-cms.sql, once, in Supabase SQL Editor.
-- No existing rows, content, authentication settings or storage objects are removed.
create or replace function public.nv_is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;
revoke all on function public.nv_is_admin() from public;
grant execute on function public.nv_is_admin() to authenticated;

create table if not exists public.landing_pages (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(title) between 1 and 240),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug)<=80),
 description text,
 kind text not null check(kind in ('html','pdf')),
 html text check(octet_length(html)<=1048576),
 base_url text,
 file_url text,
 source_path text,
 source_name text,
 status text not null default 'draft' check(status in ('draft','published','archived')),
 published_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((kind='html' and html is not null and base_url is not null) or (kind='pdf' and file_url is not null))
);
create index if not exists nv_pages_status_idx on public.landing_pages(status,published_at);
alter table public.landing_pages enable row level security;
drop policy if exists nv_public_pages on public.landing_pages;
create policy nv_public_pages on public.landing_pages for select to anon,authenticated using(status='published' and (published_at is null or published_at<=now()));
drop policy if exists nv_admin_pages on public.landing_pages;
create policy nv_admin_pages on public.landing_pages for all to authenticated using(public.nv_is_admin()) with check(public.nv_is_admin());
grant select on public.landing_pages to anon;
grant select,insert,update on public.landing_pages to authenticated;
create or replace function public.nv_touch_updated_at()
returns trigger language plpgsql set search_path=public as $$ begin new.updated_at=now();return new;end; $$;
drop trigger if exists nv_pages_updated on public.landing_pages;
create trigger nv_pages_updated before update on public.landing_pages for each row execute function public.nv_touch_updated_at();

insert into storage.buckets(id,name,public,file_size_limit)
values('landing-assets','landing-assets',true,52428800),('landing-sources','landing-sources',false,20971520)
on conflict(id) do nothing;
drop policy if exists nv_admin_landing_upload on storage.objects;
create policy nv_admin_landing_upload on storage.objects for insert to authenticated with check(bucket_id in ('landing-assets','landing-sources') and public.nv_is_admin());
drop policy if exists nv_admin_landing_read on storage.objects;
create policy nv_admin_landing_read on storage.objects for select to authenticated using(bucket_id in ('landing-assets','landing-sources') and public.nv_is_admin());

create table if not exists public.site_visits (
 id bigint generated always as identity primary key,
 visitor_id uuid not null,
 path text not null check(length(path)<=240 and path like '/%'),
 country text not null default 'Unknown',
 region text not null default 'Unknown',
 recorded_at timestamptz not null default now()
);
create index if not exists nv_visits_time_idx on public.site_visits(recorded_at desc);
create index if not exists nv_visits_visitor_idx on public.site_visits(visitor_id,recorded_at desc);
alter table public.site_visits enable row level security;
revoke all on public.site_visits from anon,authenticated;
grant all on public.site_visits to service_role;
grant usage,select on sequence public.site_visits_id_seq to service_role;

-- Public clients cannot supply a country/region or read raw visitor records.
create or replace function public.nv_record_visit(p_visitor uuid,p_path text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 if p_visitor is null or p_path is null or length(p_path)>240 or left(p_path,1)<>'/' then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended(p_visitor::text,0));
 if (select count(*) from public.site_visits where visitor_id=p_visitor and recorded_at>now()-interval '1 minute')>=10 then return false;end if;
 if exists(select 1 from public.site_visits where visitor_id=p_visitor and path=split_part(p_path,'?',1) and recorded_at>now()-interval '30 seconds') then return false;end if;
 insert into public.site_visits(visitor_id,path) values(p_visitor,left(split_part(p_path,'?',1),240));
 return true;
end; $$;
revoke all on function public.nv_record_visit(uuid,text) from public;
grant execute on function public.nv_record_visit(uuid,text) to anon,authenticated;

-- Only the server function may attach location data. No raw IP is stored here.
create or replace function public.nv_record_located_visit(p_visitor uuid,p_path text,p_country text,p_region text)
returns boolean language plpgsql security definer set search_path=public as $$
declare saved boolean;
begin
 saved:=public.nv_record_visit(p_visitor,p_path);
 if saved then update public.site_visits set country=left(coalesce(nullif(p_country,''),'Unknown'),80),region=left(coalesce(nullif(p_region,''),'Unknown'),100) where id=(select id from public.site_visits where visitor_id=p_visitor order by id desc limit 1);end if;
 return saved;
end; $$;
revoke all on function public.nv_record_located_visit(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.nv_record_located_visit(uuid,text,text,text) to service_role;

create or replace function public.nv_analytics_summary(p_days integer default 30)
returns jsonb language plpgsql security definer set search_path=public as $$
declare since_time timestamptz; result jsonb;
begin
 if not public.nv_is_admin() then raise exception 'Admin access required';end if;
 if p_days not in (7,30,90) then raise exception 'Choose 7, 30 or 90 days';end if;
 since_time:=now()-make_interval(days=>p_days);
 select jsonb_build_object(
  'visitors',count(distinct visitor_id),'pageviews',count(*),
  'countries',count(distinct country) filter(where country<>'Unknown'),
  'located_views',count(*) filter(where country<>'Unknown'),
  'top_countries',coalesce((select jsonb_agg(t) from (select country label,count(*) views from public.site_visits where recorded_at>=since_time group by country order by count(*) desc limit 10)t),'[]'::jsonb),
  'top_regions',coalesce((select jsonb_agg(t) from (select region||case when country<>'Unknown' then ', '||country else '' end label,count(*) views from public.site_visits where recorded_at>=since_time group by region,country order by count(*) desc limit 10)t),'[]'::jsonb),
  'last_visit',max(recorded_at)
 ) into result from public.site_visits where recorded_at>=since_time;
 return result;
end; $$;
revoke all on function public.nv_analytics_summary(integer) from public,anon;
grant execute on function public.nv_analytics_summary(integer) to authenticated;

-- Public resume/CV setting. This stores only the currently active file URL.
-- Existing PDFs stay in Storage, so replacement is non-destructive.
create table if not exists public.nv_site_settings (
 key text primary key check (key ~ '^[a-z0-9_]{1,80}$'),
 value jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now()
);
create or replace function public.nv_site_setting_updated_at()
returns trigger language plpgsql security invoker set search_path=public
as $$ begin new.updated_at=now();return new;end; $$;
drop trigger if exists nv_site_settings_updated on public.nv_site_settings;
create trigger nv_site_settings_updated before update on public.nv_site_settings
for each row execute function public.nv_site_setting_updated_at();
alter table public.nv_site_settings enable row level security;
drop policy if exists nv_public_resume_setting on public.nv_site_settings;
create policy nv_public_resume_setting on public.nv_site_settings for select
to anon,authenticated using(key='resume');
drop policy if exists nv_admin_site_settings on public.nv_site_settings;
create policy nv_admin_site_settings on public.nv_site_settings for all
to authenticated using(public.nv_is_admin()) with check(public.nv_is_admin());
grant select on public.nv_site_settings to anon;
grant select,insert,update on public.nv_site_settings to authenticated;
insert into public.nv_site_settings(key,value)
values('resume',jsonb_build_object(
 'url','https://nobirstrategy.online/assets/portfolio/nobir-hossen-resume-2026.pdf',
 'title','Nobir Hossen, Resume',
 'file_name','nobir-hossen-resume-2026.pdf',
 'updated_at',now()
)) on conflict(key) do nothing;
comment on table public.nv_site_settings is
'Small public site settings managed by the admin dashboard. Resume replacement preserves previous uploaded files.';
notify pgrst,'reload schema';

commit;
