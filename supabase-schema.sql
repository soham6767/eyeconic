-- Eyeconic Storefront Database Schema & Row Level Security
-- Run this script once in Supabase Dashboard -> SQL Editor -> New query -> Run

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_id text unique not null,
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
  payment_method text not null default 'COD / UPI',
  status text not null default 'Order Confirmed — Preparing for Dispatch (2–3 working days)',
  tracking_note text,
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;

-- 1. Customers can place new orders (INSERT only; no public SELECT/UPDATE/DELETE)
drop policy if exists "Public can place orders" on public.orders;
create policy "Public can place orders"
  on public.orders
  for insert
  to anon, authenticated
  with check (
    char_length(trim(order_id)) >= 6
    and char_length(trim(customer_name)) >= 2
    and char_length(trim(phone)) >= 6
    and total >= 0
  );

-- 2. Authenticated store owner can read and update orders from /admin or Supabase Dashboard
drop policy if exists "Authenticated owner can view orders" on public.orders;
create policy "Authenticated owner can view orders"
  on public.orders
  for select
  to authenticated
  using (true);

drop policy if exists "Authenticated owner can update orders" on public.orders;
create policy "Authenticated owner can update orders"
  on public.orders
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated owner can delete orders" on public.orders;
create policy "Authenticated owner can delete orders"
  on public.orders
  for delete
  to authenticated
  using (true);

-- 3. Secure Track Order RPC: only returns status if BOTH Order ID and matching Email or Phone match
create or replace function public.track_eyeconic_order(p_order_id text, p_contact text)
returns table (
  order_id text,
  customer_name text,
  status text,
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
    o.tracking_note,
    o.total,
    o.items,
    o.created_at
  from public.orders o
  where lower(trim(o.order_id)) = lower(trim(p_order_id))
    and (
      lower(trim(o.email)) = lower(trim(p_contact))
      or regexp_replace(o.phone, '\D', '', 'g') = regexp_replace(p_contact, '\D', '', 'g')
    )
  limit 1;
$$;

grant execute on function public.track_eyeconic_order(text, text) to anon, authenticated;
