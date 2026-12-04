-- Better Than Beauty Inventory Schema for Supabase
-- Run this script once in your Supabase project's SQL Editor.

create table if not exists public.btb_products (
  id text primary key,
  sku text not null unique,
  name text not null,
  category text not null,
  format text not null default 'Format standard',
  price_dt numeric(10, 2) not null default 0,
  stock integer not null default 0 check (stock >= 0),
  min_stock integer not null default 8 check (min_stock >= 0),
  target_stock integer not null default 25 check (target_stock >= 0),
  supplier text not null default 'Labo Botanique Tunis',
  batch_code text not null default 'LOT-2612',
  warehouse_zone text not null default 'Zone A · L’Aouina',
  image_url text,
  product_url text not null default 'https://better-than-beauty.com/tous-nos-produits/',
  updated_at timestamptz not null default now(),
  last_updated_by text
);

create index if not exists idx_btb_products_updated_at
  on public.btb_products (updated_at desc);

create table if not exists public.btb_movements (
  id text primary key,
  product_id text not null,
  product_name text not null,
  sku text not null,
  type text not null check (type in ('in', 'out', 'adjustment')),
  delta integer not null,
  previous_stock integer not null check (previous_stock >= 0),
  new_stock integer not null check (new_stock >= 0),
  reason text not null,
  user_name text,
  created_at timestamptz not null default now()
);

create index if not exists idx_btb_movements_created_at
  on public.btb_movements (created_at desc);

alter table public.btb_products enable row level security;
alter table public.btb_movements enable row level security;
