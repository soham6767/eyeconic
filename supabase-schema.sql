-- Eyeconic Storefront Hardened Database Schema & Row Level Security
-- Run this script once in Supabase Dashboard -> SQL Editor -> New query -> Run

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_id text unique not null,
  razorpay_payment_id text,
  customer_name text not null,
  email text not null,
  phone text not null,
  shipping_address text not null,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(10,2) not null,
  discount_percent integer not null default 0,
  discount_amount numeric(10,2) not null default 0,
  coupon_code text,
  total numeric(10,2) not null,
  payment_method text not null default 'Razorpay Online',
  status text not null default 'Order Confirmed — Preparing for Dispatch (2–3 working days)',
  tracking_id text,
  tracking_note text,
  created_at timestamptz not null default now()
);

alter table public.orders add column if not exists razorpay_payment_id text;
alter table public.orders add column if not exists tracking_id text;

-- Enforce integrity constraints and atomic payment deduplication
do $$
begin
  alter table public.orders drop constraint if exists orders_subtotal_positive;
  alter table public.orders add constraint orders_subtotal_positive check (subtotal > 0);

  alter table public.orders drop constraint if exists orders_total_positive;
  alter table public.orders add constraint orders_total_positive check (total > 0);

  alter table public.orders drop constraint if exists orders_discount_percent_range;
  alter table public.orders add constraint orders_discount_percent_range check (discount_percent >= 0 and discount_percent <= 100);

  alter table public.orders drop constraint if exists orders_discount_amount_nonneg;
  alter table public.orders add constraint orders_discount_amount_nonneg check (discount_amount >= 0);

  alter table public.orders drop constraint if exists orders_order_id_len;
  alter table public.orders add constraint orders_order_id_len check (char_length(trim(order_id)) >= 6);
end $$;

create unique index if not exists orders_razorpay_payment_id_uidx
  on public.orders (razorpay_payment_id)
  where razorpay_payment_id is not null;

-- Grant explicit app_metadata admin role to the store owner account
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
where lower(email) = 'sohamchandanshive9@gmail.com';

alter table public.orders enable row level security;

-- 1. Block all anonymous / client-side direct INSERTs into public.orders.
-- Verified paid orders are inserted exclusively server-side via SUPABASE_SERVICE_ROLE_KEY.
drop policy if exists "Public can place orders" on public.orders;

-- 2. Only authenticated users with server-controlled app_metadata.role = 'admin' can access orders.
drop policy if exists "Authenticated owner can view orders" on public.orders;
create policy "Authenticated owner can view orders"
  on public.orders
  for select
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

drop policy if exists "Authenticated owner can update orders" on public.orders;
create policy "Authenticated owner can update orders"
  on public.orders
  for update
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

drop policy if exists "Authenticated owner can delete orders" on public.orders;
create policy "Authenticated owner can delete orders"
  on public.orders
  for delete
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- 3. Rate-limited Track Order RPC: locked to backend service_role proxy + normalized 10-digit Indian phone match
drop function if exists public.track_eyeconic_order(text, text);
create or replace function public.track_eyeconic_order(p_order_id text, p_contact text)
returns table (
  order_id text,
  customer_name text,
  status text,
  tracking_id text,
  tracking_note text,
  total numeric,
  items jsonb,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    o.order_id,
    o.customer_name,
    o.status,
    o.tracking_id,
    o.tracking_note,
    o.total,
    o.items,
    o.created_at
  from public.orders o
  where char_length(trim(coalesce(p_order_id, ''))) >= 6
    and char_length(trim(coalesce(p_contact, ''))) >= 5
    and lower(trim(o.order_id)) = lower(trim(p_order_id))
    and (
      lower(trim(o.email)) = lower(trim(p_contact))
      or (
        char_length(regexp_replace(coalesce(p_contact, ''), '\D', '', 'g')) >= 10
        and right(regexp_replace(coalesce(o.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_contact, ''), '\D', '', 'g'), 10)
      )
    )
  limit 1;
$$;

revoke all on function public.track_eyeconic_order(text, text) from public;
revoke all on function public.track_eyeconic_order(text, text) from anon, authenticated;
grant execute on function public.track_eyeconic_order(text, text) to service_role;

-- 4. Dynamic Products Catalog Table (Single source of truth for Storefront, Admin & Checkout)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text default '',
  price numeric(10,2) not null check (price > 0),
  original_price numeric(10,2),
  stock integer not null default 0 check (stock >= 0),
  primary_category text not null check (
    primary_category in ('rings','necklace','pendant','charms','ear-rings','bracelets')
  ),
  extra_categories text[] not null default '{}',
  audience text not null check (audience in ('men','women','unisex')),
  themes text[] not null default '{}',
  images text[] not null default '{}',
  material text default '',
  sizing text default '',
  care_note text default '',
  is_new boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products add column if not exists material text default '';
alter table public.products add column if not exists sizing text default '';
alter table public.products add column if not exists care_note text default '';
alter table public.products add column if not exists is_new boolean not null default false;

create index if not exists products_active_cat_aud_idx
  on public.products (is_active, primary_category, audience);

alter table public.products enable row level security;

drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products"
  on public.products
  for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Admins can view all products" on public.products;
create policy "Admins can view all products"
  on public.products
  for select
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

drop policy if exists "Admins can insert products" on public.products;
create policy "Admins can insert products"
  on public.products
  for insert
  to authenticated
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

drop policy if exists "Admins can update products" on public.products;
create policy "Admins can update products"
  on public.products
  for update
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

drop policy if exists "Admins can delete products" on public.products;
create policy "Admins can delete products"
  on public.products
  for delete
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- Atomic stock decrement RPC executed server-side only after verified payment capture
create or replace function public.decrement_product_stock(p_slug text, p_qty int)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_stock integer;
begin
  if p_qty is null or p_qty <= 0 then
    return null;
  end if;

  update public.products
  set stock = greatest(0, stock - p_qty),
      updated_at = now()
  where slug = p_slug
  returning stock into v_new_stock;

  return v_new_stock;
end;
$$;

revoke all on function public.decrement_product_stock(text, int) from public;
revoke all on function public.decrement_product_stock(text, int) from anon, authenticated;
grant execute on function public.decrement_product_stock(text, int) to service_role;

-- 5. Customer Support Tickets Table
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_id text unique not null,
  customer_name text not null,
  email text not null,
  order_id text,
  category text not null default 'General Query',
  subject text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists support_tickets_status_created_idx
  on public.support_tickets (status, created_at desc);

alter table public.support_tickets enable row level security;

-- Public reads/writes are blocked by RLS; submissions go through contact-submit.js (service_role).
drop policy if exists "Admins can view support tickets" on public.support_tickets;
create policy "Admins can view support tickets"
  on public.support_tickets
  for select
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

drop policy if exists "Admins can update support tickets" on public.support_tickets;
create policy "Admins can update support tickets"
  on public.support_tickets
  for update
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- 6. Supabase Storage Bucket & Policies for Product Images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
  on storage.objects
  for select
  to public
  using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
  );

drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
  )
  with check (
    bucket_id = 'product-images'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
  );

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
  );
