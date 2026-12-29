-- Circular Blueprint Studio — Initial Supabase Migration (0001)
-- Compatible with GitHub-to-Supabase auto-sync & Supabase CLI

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Circular Maker',
  avatar_url text,
  language text not null default 'en' check (language in ('en', 'ar')),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

create table if not exists public.saved_blueprints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_title text not null,
  difficulty text not null default 'Easy',
  estimated_time_min integer not null default 15,
  safety_status jsonb not null default '{}'::jsonb,
  items_detected jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  impact_metrics jsonb not null default '{}'::jsonb,
  tools_required jsonb not null default '[]'::jsonb,
  finishing_tips jsonb not null default '[]'::jsonb,
  best_finish_prompt text,
  preview_image text,
  created_at timestamptz not null default now()
);

alter table public.saved_blueprints enable row level security;

create policy "Users manage own saved blueprints"
  on public.saved_blueprints for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.blueprint_feedback (
  id uuid primary key default gen_random_uuid(),
  blueprint_id uuid references public.saved_blueprints(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  project_title text,
  rating integer not null check (rating between 1 and 5),
  note text,
  created_at timestamptz not null default now()
);

alter table public.blueprint_feedback enable row level security;

create policy "Top rated feedback readable for quality context"
  on public.blueprint_feedback for select
  using (rating >= 4 or auth.uid() = user_id);

create policy "Users can submit blueprint feedback"
  on public.blueprint_feedback for insert
  with check (auth.uid() = user_id or user_id is null);
