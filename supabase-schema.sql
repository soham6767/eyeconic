-- Eyeconic Storefront Hardened Database Schema & Row Level Security
-- Run this script once in Supabase Dashboard -> SQL Editor -> New query -> Run
-- NOTE: Requires SUPABASE_SERVICE_ROLE_KEY in Netlify Environment Variables so verified
-- orders are inserted strictly from the backend after Razorpay API verification.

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
  payment_method text not null default 'Razorpay Online',
  status text not null default 'Order Confirmed — Preparing for Dispatch (2–3 working days)',
  tracking_note text,
  created_at timestamptz not null default now()
);

-- Enforce integrity constraints on both new and existing tables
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

alter table public.orders enable row level security;

-- 1. Block all anonymous / client-side direct INSERTs into public.orders.
-- Verified paid orders are inserted exclusively server-side via SUPABASE_SERVICE_ROLE_KEY.
drop policy if exists "Public can place orders" on public.orders;

-- 2. Only the verified store owner account can read, update, or delete orders from /admin.
drop policy if exists "Authenticated owner can view orders" on public.orders;
create policy "Authenticated owner can view orders"
  on public.orders
  for select
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'sohamchandanshive9@gmail.com');

drop policy if exists "Authenticated owner can update orders" on public.orders;
create policy "Authenticated owner can update orders"
  on public.orders
  for update
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'sohamchandanshive9@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'sohamchandanshive9@gmail.com');

drop policy if exists "Authenticated owner can delete orders" on public.orders;
create policy "Authenticated owner can delete orders"
  on public.orders
  for delete
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'sohamchandanshive9@gmail.com');

-- 3. Hardened Track Order RPC: requires valid Order ID AND matching Email or >= 6-digit Phone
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
  where char_length(trim(coalesce(p_order_id, ''))) >= 6
    and char_length(trim(coalesce(p_contact, ''))) >= 5
    and lower(trim(o.order_id)) = lower(trim(p_order_id))
    and (
      lower(trim(o.email)) = lower(trim(p_contact))
      or (
        char_length(regexp_replace(coalesce(p_contact, ''), '\D', '', 'g')) >= 6
        and regexp_replace(coalesce(o.phone, ''), '\D', '', 'g') = regexp_replace(coalesce(p_contact, ''), '\D', '', 'g')
      )
    )
  limit 1;
$$;

revoke all on function public.track_eyeconic_order(text, text) from public;
grant execute on function public.track_eyeconic_order(text, text) to anon, authenticated;
