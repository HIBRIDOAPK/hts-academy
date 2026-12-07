-- Independent of academic products, prices, subscriptions and enrollment.
create table public.hts_commercial_catalog (
  code text primary key check (code ~ '^[A-Z0-9][A-Z0-9-]{0,39}$'),
  brand text not null check (char_length(brand) between 1 and 100),
  model text not null check (char_length(model) between 1 and 150),
  category text not null check (char_length(category) between 1 and 120),
  subcategory text check (char_length(subcategory) <= 160),
  description text check (char_length(description) <= 8000),
  installation text check (char_length(installation) <= 100),
  recommended text check (char_length(recommended) <= 250),
  site text check (site in ('indoor', 'outdoor', 'both')),
  technology text[] not null default '{}' check (cardinality(technology) <= 12),
  features text[] not null default '{}' check (cardinality(features) <= 16),
  price_usd numeric(12,2) check (price_usd >= 0),
  price_pen numeric(12,2) check (price_pen >= 0),
  availability text check (availability in ('available', 'unavailable')),
  image_path text check (image_path ~ '^[a-z0-9][a-z0-9-]{0,80}\.webp$'),
  published boolean not null default false,
  search_text text generated always as (brand || ' ' || model || ' ' || code) stored
);

create index hts_commercial_category_idx on public.hts_commercial_catalog (category, code) where published;
create index hts_commercial_usd_idx on public.hts_commercial_catalog (price_usd, code) where published;
create index hts_commercial_pen_idx on public.hts_commercial_catalog (price_pen, code) where published;

alter table public.hts_commercial_catalog enable row level security;
revoke all on public.hts_commercial_catalog from public, anon, authenticated;
grant select on public.hts_commercial_catalog to anon, authenticated;
grant select, insert, update, delete on public.hts_commercial_catalog to service_role;

create policy hts_commercial_published on public.hts_commercial_catalog
  for select to anon, authenticated using (published);

-- Public product photos only. Browser roles receive no write policy.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hts-catalog', 'hts-catalog', true, 262144, array['image/webp']);
