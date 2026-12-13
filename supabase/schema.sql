create extension if not exists pgcrypto;

create table if not exists public.tenders (
  id uuid primary key default gen_random_uuid(),
  bzp_object_id text not null unique,
  bzp_number text not null,
  tender_id text,
  notice_type text not null check (notice_type in ('ContractNotice', 'TenderResultNotice')),
  title text not null,
  cpv_codes text[] not null default '{}',
  matched_categories text[] not null default '{}',
  match_reason text not null,
  buyer_name text,
  buyer_city text,
  investment_city text,
  province_code text,
  zone text not null check (zone in ('P1', 'P2')),
  score integer not null default 0,
  deadline_at timestamptz,
  awarded_value numeric(14, 2),
  source_url text not null,
  tender_url text,
  html_excerpt text,
  published_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.tenders add column if not exists investment_city text;

create index if not exists idx_tenders_published on public.tenders (published_at desc);
create index if not exists idx_tenders_zone_type on public.tenders (zone, notice_type);
create index if not exists idx_tenders_cpv on public.tenders using gin (cpv_codes);

create table if not exists public.contractors (
  id uuid primary key default gen_random_uuid(),
  nip text not null unique,
  name text not null,
  city text,
  address text,
  vat_status text,
  website text,
  email text,
  phone text,
  email_source text check (email_source in ('website', 'manual', 'none')) default 'none',
  contact_status text not null check (contact_status in ('pending', 'enriched', 'manual')) default 'pending',
  do_not_contact boolean not null default false,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_contractors_nip on public.contractors (nip);

create table if not exists public.tender_awards (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null references public.tenders(id) on delete cascade,
  contractor_id uuid not null references public.contractors(id) on delete cascade,
  awarded_price numeric(14, 2),
  created_at timestamptz not null default now(),
  unique (tender_id, contractor_id)
);

create table if not exists public.outreach_drafts (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null references public.tenders(id) on delete cascade,
  contractor_id uuid not null references public.contractors(id) on delete cascade,
  recipient_email text,
  subject text not null,
  body_text text not null,
  status text not null check (status in ('draft', 'sent', 'rejected', 'failed')) default 'draft',
  telegram_message_id bigint,
  smtp_message_id text,
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tender_id, contractor_id)
);

create index if not exists idx_outreach_status on public.outreach_drafts (status, created_at desc);

create table if not exists public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  fetched_count integer not null default 0,
  matched_count integer not null default 0,
  new_drafts_count integer not null default 0,
  errors jsonb not null default '[]'::jsonb
);
