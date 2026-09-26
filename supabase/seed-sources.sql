-- biasly news sources seed.
--
-- Run once in Supabase Dashboard -> SQL Editor after supabase/schema.sql. Safe to re-run.
-- Source homepage URLs live here and in the sources table only, never in scraping code
-- (AGENTS.md sections 7 and 8). parser_strategy picks the module in lib/parsing/strategies/.

insert into public.sources (name, listing_url, parser_strategy, is_active)
values
  ('BBC News', 'https://www.bbc.com/news', 'bbc', true),
  ('NPR', 'https://www.npr.org/', 'npr', true),
  ('The Guardian', 'https://www.theguardian.com/us', 'guardian', true),
  ('Reuters', 'https://www.reuters.com/', 'reuters', true),
  ('Fox News', 'https://www.foxnews.com/', 'fox', true),
  ('AP News', 'https://apnews.com/', 'ap', true)
on conflict (name) do update
set
  listing_url = excluded.listing_url,
  parser_strategy = excluded.parser_strategy,
  is_active = excluded.is_active,
  updated_at = now();

-- Deactivate the placeholder source. It is kept, not deleted, because articles may reference it.
update public.sources
set is_active = false, updated_at = now()
where listing_url = 'https://www.example-news-site.com/';
