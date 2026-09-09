-- Safe, additive CV/Resume setting for the Public Work page.
-- Run once in the existing Supabase project's SQL Editor.
-- No portfolio, blog, course, user, media, auth or storage data is changed or deleted.

begin;

create or replace function public.nv_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.nv_is_admin() from public;
grant execute on function public.nv_is_admin() to authenticated;

create table if not exists public.nv_site_settings (
  key text primary key check (key ~ '^[a-z0-9_]{1,80}$'),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.nv_site_setting_updated_at()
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

drop trigger if exists nv_site_settings_updated on public.nv_site_settings;
create trigger nv_site_settings_updated
before update on public.nv_site_settings
for each row execute function public.nv_site_setting_updated_at();

alter table public.nv_site_settings enable row level security;

drop policy if exists nv_public_resume_setting on public.nv_site_settings;
create policy nv_public_resume_setting
on public.nv_site_settings
for select
to anon, authenticated
using (key = 'resume');

drop policy if exists nv_admin_site_settings on public.nv_site_settings;
create policy nv_admin_site_settings
on public.nv_site_settings
for all
to authenticated
using (public.nv_is_admin())
with check (public.nv_is_admin());

grant select on public.nv_site_settings to anon;
grant select, insert, update on public.nv_site_settings to authenticated;

insert into public.nv_site_settings (key, value)
values (
  'resume',
  jsonb_build_object(
    'url', 'https://nobirstrategy.online/assets/portfolio/nobir-hossen-resume-2026.pdf',
    'title', 'Nobir Hossen, Resume',
    'file_name', 'nobir-hossen-resume-2026.pdf',
    'updated_at', now()
  )
)
on conflict (key) do nothing;

comment on table public.nv_site_settings is
  'Small public site settings managed by the admin dashboard. Resume replacement preserves previous uploaded files.';

notify pgrst, 'reload schema';

commit;
