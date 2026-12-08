-- Site CMS and richer school profiles
alter table public.entities
 add column if not exists uai_code text,
 add column if not exists official_name text,
 add column if not exists school_kind text,
 add column if not exists academy text,
 add column if not exists address text,
 add column if not exists postal_code text,
 add column if not exists website_url text,
 add column if not exists geocoded_at timestamptz,
 add column if not exists geocoding_query text;
create index if not exists entities_uai_code_idx on public.entities (uai_code) where uai_code is not null;
create index if not exists entities_school_location_idx on public.entities (latitude, longitude) where entity_type = 'establishment';
create table if not exists public.site_settings (
 id text primary key,
 content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
 updated_by uuid references public.profiles(id) on delete set null,
 updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from public, anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
drop policy if exists "public reads site settings" on public.site_settings;
create policy "public reads site settings" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "editors manage site settings" on public.site_settings;
create policy "editors manage site settings" on public.site_settings for all to authenticated using (public.can_edit_content()) with check (public.can_edit_content());

insert into public.site_settings (id,content) values ('main','{}'::jsonb) on conflict (id) do nothing;
