-- MySideHustleGrid monetization foundation.
-- Apply only to a Supabase project controlled by the site owner.

create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('super_admin', 'admin', 'editor');
exception when duplicate_object then null;
end $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

create or replace function public.is_admin(_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(_user_id, 'super_admin')
      or public.has_role(_user_id, 'admin');
$$;

-- The initial super-admin is granted only by a database trigger after the
-- designated account has a confirmed email. No client-side email trust.
create or replace function public.bootstrap_initial_super_admin()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if lower(coalesce(new.email, '')) = 'kabuirobert7@gmail.com'
     and new.email_confirmed_at is not null then
    insert into public.user_roles (user_id, role)
    values (new.id, 'super_admin')
    on conflict (user_id, role) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_verified_bootstrap_admin on auth.users;
create trigger on_auth_user_verified_bootstrap_admin
after insert or update of email, email_confirmed_at on auth.users
for each row execute function public.bootstrap_initial_super_admin();

-- Also bootstrap the designated account if it was already confirmed before
-- this migration was applied.
insert into public.user_roles (user_id, role)
select id, 'super_admin'::public.app_role
from auth.users
where lower(coalesce(email, '')) = 'kabuirobert7@gmail.com'
  and email_confirmed_at is not null
on conflict (user_id, role) do nothing;

create table if not exists public.ad_settings (
  id boolean primary key default true check (id = true),
  global_ads_enabled boolean not null default false,
  test_mode boolean not null default true,
  rollout_notes text not null default 'Advertising remains disabled until publisher codes are configured and tested.',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.ad_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.ad_websites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text not null unique,
  notes text,
  ads_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.ad_websites (name, domain, ads_enabled)
values ('MySideHustleGrid', 'mysidehustlegrid.com', false)
on conflict (domain) do nothing;

create table if not exists public.ad_networks (
  id uuid primary key default gen_random_uuid(),
  provider text not null unique check (provider in ('adsterra', 'monetag')),
  publisher_id text,
  site_id text,
  verification_meta_tag text,
  script_snippet text,
  configuration_status text not null default 'unconfigured'
    check (configuration_status in ('unconfigured', 'pending', 'verified', 'error')),
  enabled boolean not null default false,
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.ad_networks (provider, enabled, configuration_status)
values ('adsterra', false, 'unconfigured'), ('monetag', false, 'unconfigured')
on conflict (provider) do nothing;

create table if not exists public.ad_placements (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.ad_websites(id) on delete cascade,
  network_id uuid not null references public.ad_networks(id) on delete restrict,
  slot_key text not null,
  name text not null,
  target_route text not null default '/',
  format text not null default 'banner'
    check (format in ('banner', 'native', 'social_bar', 'in_page_push', 'vignette', 'multi_tag')),
  zone_id text,
  device_target text not null default 'all'
    check (device_target in ('all', 'desktop', 'mobile', 'tablet')),
  embed_snippet text,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (website_id, slot_key)
);

create table if not exists public.ad_reporting_daily (
  id uuid primary key default gen_random_uuid(),
  report_date date not null,
  website_id uuid not null references public.ad_websites(id) on delete cascade,
  network_id uuid not null references public.ad_networks(id) on delete restrict,
  impressions bigint not null default 0 check (impressions >= 0),
  clicks bigint not null default 0 check (clicks >= 0),
  revenue numeric(14, 4) not null default 0 check (revenue >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (report_date, website_id, network_id)
);

create index if not exists ad_placements_website_enabled_idx
  on public.ad_placements (website_id, enabled);
create index if not exists ad_reporting_daily_date_idx
  on public.ad_reporting_daily (report_date desc);

-- RLS is enabled on every private monetization table.
alter table public.user_roles enable row level security;
alter table public.ad_settings enable row level security;
alter table public.ad_websites enable row level security;
alter table public.ad_networks enable row level security;
alter table public.ad_placements enable row level security;
alter table public.ad_reporting_daily enable row level security;

-- Users can see their own role assignment; super-admins can manage role records.
drop policy if exists "Users read own roles or super admins read all" on public.user_roles;
create policy "Users read own roles or super admins read all" on public.user_roles
for select to authenticated
using (user_id = auth.uid() or public.has_role(auth.uid(), 'super_admin'));
drop policy if exists "Only super admins manage roles" on public.user_roles;
create policy "Only super admins manage roles" on public.user_roles
for all to authenticated
using (public.has_role(auth.uid(), 'super_admin'))
with check (public.has_role(auth.uid(), 'super_admin'));

-- Admin UI read/write access; public delivery will later use a narrow server endpoint
-- that returns only a validated, approved placement (never raw table access).
drop policy if exists "Admins manage ad settings" on public.ad_settings;
create policy "Admins manage ad settings" on public.ad_settings
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Admins manage websites" on public.ad_websites;
create policy "Admins manage websites" on public.ad_websites
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Admins manage networks" on public.ad_networks;
create policy "Admins manage networks" on public.ad_networks
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Admins manage placements" on public.ad_placements;
create policy "Admins manage placements" on public.ad_placements
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Admins manage daily reporting" on public.ad_reporting_daily;
create policy "Admins manage daily reporting" on public.ad_reporting_daily
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Public/anon roles deliberately receive no direct table policies or grants.
revoke all on public.user_roles, public.ad_settings, public.ad_websites,
  public.ad_networks, public.ad_placements, public.ad_reporting_daily from anon;
grant select, insert, update, delete on public.user_roles, public.ad_settings,
  public.ad_websites, public.ad_networks, public.ad_placements,
  public.ad_reporting_daily to authenticated;

drop trigger if exists ad_settings_set_updated_at on public.ad_settings;
create trigger ad_settings_set_updated_at before update on public.ad_settings
for each row execute function public.set_updated_at();
drop trigger if exists ad_websites_set_updated_at on public.ad_websites;
create trigger ad_websites_set_updated_at before update on public.ad_websites
for each row execute function public.set_updated_at();
drop trigger if exists ad_networks_set_updated_at on public.ad_networks;
create trigger ad_networks_set_updated_at before update on public.ad_networks
for each row execute function public.set_updated_at();
drop trigger if exists ad_placements_set_updated_at on public.ad_placements;
create trigger ad_placements_set_updated_at before update on public.ad_placements
for each row execute function public.set_updated_at();
drop trigger if exists ad_reporting_daily_set_updated_at on public.ad_reporting_daily;
create trigger ad_reporting_daily_set_updated_at before update on public.ad_reporting_daily
for each row execute function public.set_updated_at();
