-- biasly database schema.
--
-- Run this whole file once in Supabase Dashboard -> SQL Editor. It is safe to re-run.
-- Keep it in sync with lib/supabase/types.ts (AGENTS.md section 7).
--
-- Access model: the app talks to Supabase only from the server with the service role
-- (Clerk handles auth, not Supabase Auth). RLS is enabled on every table with no policies,
-- and anon/authenticated get no privileges, so the public anon key can read nothing.
-- Grants are explicit because new tables are no longer exposed to the Data API by default.
--
-- pgvector (AGENTS.md section 20): re-running this file on an existing database enables the
-- extension, adds article_analyses.embedding and its index, and upgrades the functions.

create extension if not exists pgcrypto;
create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------------------
-- sources: homepage entry pages to scrape
-- ---------------------------------------------------------------------------
create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  listing_url text not null unique,
  parser_strategy text,
  is_active boolean not null default true,
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- articles: validated article detail pages, append-only
-- ---------------------------------------------------------------------------
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete restrict,
  original_url text not null unique,
  canonical_url text,
  title text not null,
  image_url text not null,
  published_at timestamptz not null,
  raw_text text not null,
  scraped_at timestamptz not null default now(),
  analyzed_at timestamptz
);

create unique index if not exists articles_canonical_url_key
  on public.articles (canonical_url)
  where canonical_url is not null;

create index if not exists articles_source_id_idx
  on public.articles (source_id);

create index if not exists articles_home_feed_idx
  on public.articles (published_at desc)
  where analyzed_at is not null;

-- ---------------------------------------------------------------------------
-- article_analyses: one AI analysis per article
-- ---------------------------------------------------------------------------
create table if not exists public.article_analyses (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null unique references public.articles (id) on delete cascade,
  summary text not null,
  sentiment_score numeric(4, 3) not null check (sentiment_score between -1 and 1),
  sentiment_label text not null check (sentiment_label in ('positive', 'neutral', 'negative')),
  bias_label text not null check (bias_label in ('left', 'center', 'right', 'mixed', 'unclear')),
  left_percentage smallint not null check (left_percentage between 0 and 100),
  center_percentage smallint not null check (center_percentage between 0 and 100),
  right_percentage smallint not null check (right_percentage between 0 and 100),
  bias_score numeric(4, 3) generated always as ((right_percentage - left_percentage)::numeric / 100) stored,
  confidence numeric(4, 3) not null check (confidence between 0 and 1),
  framing_notes text not null,
  loaded_terms text[] not null default '{}',
  disclaimer text not null,
  model text not null,
  created_at timestamptz not null default now(),
  constraint article_analyses_percentages_sum_check
    check (left_percentage + center_percentage + right_percentage = 100)
);

-- ---------------------------------------------------------------------------
-- logs: pipeline events
-- ---------------------------------------------------------------------------
create table if not exists public.logs (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('info', 'warn', 'error')),
  scope text not null,
  message text not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists logs_created_at_idx
  on public.logs (created_at desc);

-- ---------------------------------------------------------------------------
-- oxylabs_schedules / oxylabs_schedule_runs
-- Oxylabs IDs are 64-bit integers; store them as text so they never pass
-- through a JavaScript number (AGENTS.md section 18).
-- ---------------------------------------------------------------------------
create table if not exists public.oxylabs_schedules (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null unique references public.sources (id) on delete cascade,
  oxylabs_schedule_id text not null unique,
  cron_expression text not null,
  is_active boolean not null default true,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.oxylabs_schedule_runs (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.oxylabs_schedules (id) on delete cascade,
  oxylabs_run_id text not null,
  oxylabs_job_id text not null unique,
  result_status text not null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists oxylabs_schedule_runs_schedule_id_idx
  on public.oxylabs_schedule_runs (schedule_id);

-- ---------------------------------------------------------------------------
-- pgvector (AGENTS.md section 20): one gemini-embedding-001 vector per analysis.
-- IVFFlat clusters are only good once the table holds real data, so lists is kept
-- small and match_related_articles probes every list (an exact scan). Once there are
-- thousands of analyses, raise lists to about rows / 1000 and `reindex index`.
-- ---------------------------------------------------------------------------
alter table public.article_analyses
  add column if not exists embedding extensions.vector(1536);

create index if not exists article_analyses_embedding_idx
  on public.article_analyses
  using ivfflat (embedding extensions.vector_cosine_ops)
  with (lists = 10);

-- ---------------------------------------------------------------------------
-- Pending-analysis check (AGENTS.md sections 19 and 20): an article is pending when
-- no article_analyses row exists for it, or its row has no embedding yet, regardless
-- of analyzed_at. needs_analysis is false when only the embedding is missing.
-- The return type changed with section 20, so the old signature is dropped first.
-- ---------------------------------------------------------------------------
drop function if exists public.get_pending_analysis_articles(integer);

create or replace function public.get_pending_analysis_articles(
  p_limit integer default 50,
  p_article_ids uuid[] default null
)
returns table (
  id uuid,
  source_id uuid,
  original_url text,
  canonical_url text,
  title text,
  image_url text,
  published_at timestamptz,
  raw_text text,
  scraped_at timestamptz,
  analyzed_at timestamptz,
  needs_analysis boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    a.id, a.source_id, a.original_url, a.canonical_url, a.title, a.image_url,
    a.published_at, a.raw_text, a.scraped_at, a.analyzed_at,
    aa.id is null as needs_analysis
  from public.articles a
  left join public.article_analyses aa on aa.article_id = a.id
  where (aa.id is null or aa.embedding is null)
    and (p_article_ids is null or a.id = any (p_article_ids))
  order by a.scraped_at asc
  limit p_limit;
$$;

-- ---------------------------------------------------------------------------
-- Related articles (AGENTS.md section 20): nearest analyzed articles by cosine
-- distance to the given embedding, excluding the article itself.
-- ---------------------------------------------------------------------------
create or replace function public.match_related_articles(
  p_article_id uuid,
  p_query_embedding extensions.vector(1536),
  p_match_count integer default 5
)
returns table (
  id uuid,
  title text,
  image_url text,
  published_at timestamptz,
  source_name text,
  similarity double precision
)
language sql
stable
security invoker
set search_path = ''
set ivfflat.probes = 10
as $$
  select
    a.id, a.title, a.image_url, a.published_at, s.name as source_name,
    1 - (aa.embedding operator(extensions.<=>) p_query_embedding) as similarity
  from public.article_analyses aa
  join public.articles a on a.id = aa.article_id
  join public.sources s on s.id = a.source_id
  where aa.embedding is not null
    and a.analyzed_at is not null
    and a.id <> p_article_id
  order by aa.embedding operator(extensions.<=>) p_query_embedding
  limit least(greatest(p_match_count, 0), 20);
$$;

-- ---------------------------------------------------------------------------
-- Security: RLS on, anon/authenticated locked out, service_role granted.
-- ---------------------------------------------------------------------------
alter table public.sources enable row level security;
alter table public.articles enable row level security;
alter table public.article_analyses enable row level security;
alter table public.logs enable row level security;
alter table public.oxylabs_schedules enable row level security;
alter table public.oxylabs_schedule_runs enable row level security;

revoke all on
  public.sources,
  public.articles,
  public.article_analyses,
  public.logs,
  public.oxylabs_schedules,
  public.oxylabs_schedule_runs
from anon, authenticated;

grant select, insert, update, delete on
  public.sources,
  public.articles,
  public.article_analyses,
  public.logs,
  public.oxylabs_schedules,
  public.oxylabs_schedule_runs
to service_role;

revoke execute on function public.get_pending_analysis_articles(integer, uuid[]) from public, anon, authenticated;
grant execute on function public.get_pending_analysis_articles(integer, uuid[]) to service_role;

revoke execute on function public.match_related_articles(uuid, extensions.vector, integer) from public, anon, authenticated;
grant execute on function public.match_related_articles(uuid, extensions.vector, integer) to service_role;
