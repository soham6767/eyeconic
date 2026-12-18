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
alter table public.orders add column if not exists user_id uuid references auth.users(id);
create index if not exists orders_user_id_idx on public.orders (user_id);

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

-- Grant explicit app_metadata admin role to your store owner account (run once with your admin email):
-- update auth.users
-- set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
-- where lower(email) = 'admin@your-domain.example';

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
    primary_category in ('rings','necklace','pendant','charms','ear-rings','bracelets','nose-ring','waist-chain','hamper')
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

do $$
begin
  alter table public.products drop constraint if exists products_primary_category_check;
  alter table public.products add constraint products_primary_category_check check (
    primary_category in ('rings','necklace','pendant','charms','ear-rings','bracelets','nose-ring','waist-chain','hamper')
  );

  update public.products set primary_category = 'nose-ring'
  where primary_category = 'ear-rings' and 'nose-ring' = any(extra_categories);

  update public.products set primary_category = 'waist-chain'
  where primary_category = 'bracelets' and 'waist-chain' = any(extra_categories);

  update public.products set primary_category = 'hamper'
  where primary_category = 'charms' and ('hamper' = any(extra_categories) or 'customised-hampers' = any(extra_categories));
end $$;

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

-- Atomic stock decrement RPC executed server-side only after verified payment capture.
-- Uses FOR UPDATE row lock and reports oversold=true if stock < p_qty before clamping to 0.
drop function if exists public.decrement_product_stock(text, int);
create or replace function public.decrement_product_stock(p_slug text, p_qty int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev_stock integer;
  v_new_stock integer;
  v_found boolean := false;
begin
  if p_qty is null or p_qty <= 0 then
    return jsonb_build_object('ok', false, 'slug', coalesce(p_slug, ''), 'reason', 'invalid_qty');
  end if;

  select stock, true
  into v_prev_stock, v_found
  from public.products
  where slug = p_slug
  for update;

  if not v_found then
    return jsonb_build_object('ok', false, 'slug', coalesce(p_slug, ''), 'reason', 'not_found');
  end if;

  v_new_stock := greatest(0, v_prev_stock - p_qty);

  update public.products
  set stock = v_new_stock,
      updated_at = now()
  where slug = p_slug;

  return jsonb_build_object(
    'ok', true,
    'slug', p_slug,
    'previous_stock', v_prev_stock,
    'new_stock', v_new_stock,
    'oversold', (v_prev_stock < p_qty)
  );
end;
$$;

revoke all on function public.decrement_product_stock(text, int) from public;
revoke all on function public.decrement_product_stock(text, int) from anon, authenticated;
grant execute on function public.decrement_product_stock(text, int) to service_role;

-- 4b. Authoritative Pending Orders (stored at razorpay-create-order, promoted by verify/webhook)
create table if not exists public.pending_orders (
  razorpay_order_id text primary key,
  order_id text unique not null,
  user_id uuid references auth.users(id),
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
  created_at timestamptz not null default now()
);

alter table public.pending_orders add column if not exists user_id uuid references auth.users(id);
alter table public.pending_orders enable row level security;

-- 4c. Distributed Rate Limiting Store & Atomic Window RPC (service_role only)
create table if not exists public.rate_limits (
  key text primary key,
  hits integer not null default 1,
  window_start timestamptz not null default now()
);

alter table public.rate_limits enable row level security;

create or replace function public.check_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hits integer;
  v_now timestamptz := now();
begin
  if coalesce(trim(p_key), '') = '' or p_limit <= 0 or p_window_seconds <= 0 then
    return false;
  end if;

  delete from public.rate_limits
  where window_start < (v_now - interval '1 hour');

  delete from public.pending_orders
  where created_at < (v_now - interval '24 hours');

  insert into public.rate_limits (key, hits, window_start)
  values (p_key, 1, v_now)
  on conflict (key) do update
    set hits = case
      when public.rate_limits.window_start < (v_now - make_interval(secs => p_window_seconds))
        then 1
      else public.rate_limits.hits + 1
    end,
    window_start = case
      when public.rate_limits.window_start < (v_now - make_interval(secs => p_window_seconds))
        then v_now
      else public.rate_limits.window_start
    end
  returning hits into v_hits;

  return v_hits <= p_limit;
end;
$$;

revoke all on function public.check_rate_limit(text, int, int) from public;
revoke all on function public.check_rate_limit(text, int, int) from anon, authenticated;
grant execute on function public.check_rate_limit(text, int, int) to service_role;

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

-- 7. Customer Profiles, Signup Auto-Provisioning & Order Ownership
create table if not exists public.customer_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (char_length(trim(username)) between 2 and 40),
  email text not null,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.customer_profiles enable row level security;

create unique index if not exists idx_customer_profiles_username_lower
  on public.customer_profiles (lower(username));

drop policy if exists "Customers view own profile" on public.customer_profiles;
create policy "Customers view own profile"
  on public.customer_profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Customers update own profile" on public.customer_profiles;
create policy "Customers update own profile"
  on public.customer_profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Admins view all profiles" on public.customer_profiles;
create policy "Admins view all profiles"
  on public.customer_profiles
  for select
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

create or replace function public.handle_new_customer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_name text;
  candidate text;
begin
  base_name := regexp_replace(
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'username'), ''), split_part(coalesce(new.email, 'member'), '@', 1)),
    '[^a-zA-Z0-9_.-]+', '', 'g'
  );
  if length(base_name) < 2 then
    base_name := 'member';
  end if;
  candidate := left(base_name, 32);

  if exists (select 1 from public.customer_profiles where lower(username) = lower(candidate)) then
    candidate := left(base_name, 25) || '_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  begin
    insert into public.customer_profiles (id, username, email)
    values (new.id, candidate, lower(coalesce(new.email, '')))
    on conflict (id) do nothing;
  exception when unique_violation then
    candidate := left(base_name, 22) || '_' || substr(replace(new.id::text, '-', ''), 1, 8);
    insert into public.customer_profiles (id, username, email)
    values (new.id, candidate, lower(coalesce(new.email, '')))
    on conflict (id) do nothing;
  end;
  return new;
end;
$$;

create or replace function public.guard_customer_profile_email()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'authenticated' and new.email is distinct from old.email then
    raise exception 'Email can only be changed through account verification';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_customer_profile_email on public.customer_profiles;
create trigger trg_guard_customer_profile_email
  before update on public.customer_profiles
  for each row execute function public.guard_customer_profile_email();

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_customer();

drop policy if exists "Customers view own orders" on public.orders;
create policy "Customers view own orders"
  on public.orders
  for select
  to authenticated
  using (auth.uid() = user_id);
