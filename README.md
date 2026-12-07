# Biasly

**Read the news with its framing visible.** Biasly collects real articles from news outlets, analyses each one with an LLM for sentiment and political framing, and shows readers the evidence behind every estimate.

![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-8E75B2?logo=googlegemini&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![pgvector](https://img.shields.io/badge/pgvector-4169E1?logo=postgresql&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)

---

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [API](#api)
- [Project structure](#project-structure)
- [Design decisions](#design-decisions)
- [Author](#author)

## Features

- **Automated collection.** Scheduled scrapes of each outlet's listing page, with a dedicated parser per outlet (AP, BBC, Fox News, The Guardian, NPR, Reuters) and a generic fallback.
- **AI analysis per article.** A neutral summary, a sentiment score and label, a left / center / right framing split, a framing label with confidence, and loaded terms quoted exactly from the text.
- **Related stories.** Article embeddings stored in pgvector link coverage of the same story across outlets.
- **Reader-friendly pages.** A home feed of top stories and an article page with the summary, bias analysis, framing details and related coverage.
- **Accounts.** Sign-in and sign-up with Clerk.

## How it works

```mermaid
flowchart LR
    CRON[Vercel Cron<br/>daily] --> P[/api/cron/pipeline/]
    OX[Oxylabs Scheduler] -->|scraped listing pages| P
    P --> PARSE[Per-outlet parsers<br/>Cheerio]
    PARSE -->|validated articles| DB[(Supabase Postgres)]
    P --> AN[Analysis pipeline]
    AN -->|rate-limited| G[Gemini<br/>structured output]
    AN -->|rate-limited| E[Gemini embeddings]
    G --> DB
    E --> V[(pgvector)]
    DB --> WEB[Next.js pages]
    V --> WEB
```

1. **Scrape.** Oxylabs schedules fetch each active source's listing page. The pipeline extracts article links, fetches the articles, parses them with the outlet's strategy, cleans the text and rejects anything that is not a real article.
2. **Analyse.** Pending articles are sent to Gemini in small concurrent batches. The response must match a Zod schema whose refinements check, for example, that the three framing percentages add up to exactly 100. Invalid output is retried once; articles that still fail stay pending for the next run.
3. **Embed.** Each article's title and text are embedded (1,536 dimensions) for similarity search between stories.
4. **Serve.** Next.js server components read articles, analyses and related stories from Supabase.

## Tech stack

| Layer | Technology |
| --- | --- |
| App | Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui |
| AI | Google Gemini via the Vercel AI SDK, `gemini-embedding-001` |
| Scraping | Oxylabs Web Scraper API and Scheduler, Cheerio |
| Data | Supabase Postgres, pgvector |
| Auth | Clerk |
| Hosting | Vercel, with Vercel Cron |
| Validation | Zod |

## Getting started

### Prerequisites

- Node.js 20 or later
- A Supabase project, and accounts for Clerk, Oxylabs and Google AI Studio (Gemini API key)

### Install and run

```bash
git clone https://github.com/mc2068/skew-news.git
cd skew-news
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

Create the schema by running [`supabase/schema.sql`](supabase/schema.sql), then add your sources with [`supabase/seed-sources.sql`](supabase/seed-sources.sql).

### Environment variables

Every variable is listed in [`.env.example`](.env.example). Only `NEXT_PUBLIC_*` values reach the browser.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Authentication |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Database |
| `OXY_WSA_USERNAME`, `OXY_WSA_PASSWORD` | Oxylabs scraping |
| `GEMINI_API_KEY` | Analysis and embeddings |
| `BIASLY_ADMIN_SECRET` | Shared secret for the pipeline API routes |
| `ANALYSIS_BATCH_SIZE`, `ANALYSIS_REQUESTS_PER_MINUTE`, `EMBEDDING_REQUESTS_PER_MINUTE` | Optional throughput limits |

`CRON_SECRET` is injected by Vercel on cron requests and should not be set by hand.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |

## API

Pipeline routes require the `x-biasly-admin-secret` header; the cron route accepts only Vercel Cron.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/sources` | Active sources (public, read-only) |
| `POST` | `/api/scrape` | Scrape active sources now |
| `POST` | `/api/analyze` | Analyse pending articles, or a given list of IDs |
| `GET` | `/api/oxylabs/schedules` | Stored Oxylabs schedules |
| `GET` | `/api/oxylabs/runs` | Recent scheduled runs |
| `POST` | `/api/oxylabs/scheduled-results/process` | Process completed scheduled jobs |
| `GET` | `/api/cron/pipeline` | Daily pipeline: process scheduled results, then analyse |

## Project structure

```
app/                Pages (home, article, sign-in) and API routes
components/news/    Feed cards and article-detail cards
lib/ai/             Gemini client, analysis schema, embeddings, rate limiter, limits
lib/parsing/        URL handling, article validation and one strategy per outlet
lib/pipeline/       Scrape, scheduled-processing, analysis and cron pipelines
lib/scraping/       Oxylabs client and scheduler
lib/supabase/       Server client and typed queries
supabase/           Schema and source seed SQL
prompts/            Specs written for each feature before it was built
```

## Design decisions

- **Evidence over opinion.** The model judges framing only from the article's wording, emphasis and sourcing, never from the outlet's reputation. Loaded terms must be quoted verbatim, and every analysis is stored with a disclaimer that framing is an AI estimate, not objective truth.
- **Strict output contract.** Model responses are validated against a Zod schema with semantic checks; a response that breaks them is retried once, and other failures leave the article pending rather than storing a bad analysis.
- **Free-tier friendly.** A request-pacing rate limiter, small concurrent batches, input truncation and a time budget keep each run inside Gemini quotas and Vercel's 300-second function limit. A quota error stops the run cleanly instead of failing every remaining article.
- **Secrets stay on the server.** API keys and the Supabase service role key are server-only; pipeline routes check a shared secret and the cron route checks Vercel's cron secret.

## Author

**Mohamed Chakroun**, AI engineering student at INSAT, Tunis
[GitHub](https://github.com/mc2068) · [LinkedIn](https://www.linkedin.com/in/mohamed-chakroun-250786429/)
