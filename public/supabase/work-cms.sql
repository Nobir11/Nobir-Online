-- Nobir Hossen portfolio CMS
-- Additive migration: creates new objects only and does not alter existing content tables.

create extension if not exists pgcrypto;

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

create or replace function public.set_updated_at()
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
for each row execute function public.set_updated_at();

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
