-- FoodieFind initial PostgreSQL schema. Review and apply in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cuisine text,
  description text,
  address text,
  city text,
  country text,
  latitude double precision,
  longitude double precision,
  price_level smallint check (price_level between 1 and 4),
  rating numeric(2,1),
  image_url text,
  tags text[] default '{}',
  is_verified boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists restaurants_city_idx on public.restaurants(city);
create index if not exists restaurants_cuisine_idx on public.restaurants(cuisine);
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);
create table if not exists public.swipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  liked boolean not null,
  created_at timestamptz not null default now(),
  unique(user_id, restaurant_id)
);
create table if not exists public.saved_restaurants (
  user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, restaurant_id)
);
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  provider_subscription_id text unique,
  status text not null default 'inactive',
  plan text not null default 'plus_monthly',
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);
-- Do not expose subscription status writes to clients. Update through a trusted server/webhook only.
alter table public.restaurants enable row level security;
alter table public.profiles enable row level security;
alter table public.swipes enable row level security;
alter table public.saved_restaurants enable row level security;
alter table public.subscriptions enable row level security;
create policy "Active restaurants are readable" on public.restaurants for select using (is_active = true);
create policy "Users read own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Users manage own swipes" on public.swipes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own saved restaurants" on public.saved_restaurants for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users read own subscription" on public.subscriptions for select using (auth.uid() = user_id);
