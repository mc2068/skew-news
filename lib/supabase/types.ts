// Hand-written to match supabase/schema.sql, in the shape `supabase gen types` outputs.
// Keep both files in sync (AGENTS.md section 7).

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type SentimentLabel = "positive" | "neutral" | "negative"
type FramingLabel = "left" | "center" | "right" | "mixed" | "unclear"
type LogLevel = "info" | "warn" | "error"

type ArticleRow = {
  id: string
  source_id: string
  original_url: string
  canonical_url: string | null
  title: string
  image_url: string
  /** ISO timestamp */
  published_at: string
  raw_text: string
  scraped_at: string
  analyzed_at: string | null
}

/** Pending-analysis row: the article plus whether its analysis row is missing (vs. only its embedding). */
type PendingAnalysisArticleRow = ArticleRow & { needs_analysis: boolean }

type RelatedArticleRow = {
  id: string
  title: string
  image_url: string
  /** ISO timestamp */
  published_at: string
  source_name: string
  /** Cosine similarity, 1 = identical */
  similarity: number
}

type Database = {
  public: {
    Tables: {
      sources: {
        Row: {
          id: string
          name: string
          listing_url: string
          parser_strategy: string | null
          is_active: boolean
          logo_url: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          listing_url: string
          parser_strategy?: string | null
          is_active?: boolean
          logo_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          listing_url?: string
          parser_strategy?: string | null
          is_active?: boolean
          logo_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      articles: {
        Row: ArticleRow
        Insert: {
          id?: string
          source_id: string
          original_url: string
          canonical_url?: string | null
          title: string
          image_url: string
          published_at: string
          raw_text: string
          scraped_at?: string
          analyzed_at?: string | null
        }
        Update: {
          id?: string
          source_id?: string
          original_url?: string
          canonical_url?: string | null
          title?: string
          image_url?: string
          published_at?: string
          raw_text?: string
          scraped_at?: string
          analyzed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "articles_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      article_analyses: {
        Row: {
          id: string
          article_id: string
          summary: string
          /** -1 to 1 */
          sentiment_score: number
          sentiment_label: SentimentLabel
          bias_label: FramingLabel
          left_percentage: number
          center_percentage: number
          right_percentage: number
          /** Generated: (right_percentage - left_percentage) / 100 */
          bias_score: number
          /** 0 to 1 */
          confidence: number
          framing_notes: string
          loaded_terms: string[]
          disclaimer: string
          model: string
          /** pgvector vector(1536) in text form, e.g. "[0.1,0.2,…]"; null until embedded */
          embedding: string | null
          created_at: string
        }
        Insert: {
          id?: string
          article_id: string
          summary: string
          sentiment_score: number
          sentiment_label: SentimentLabel
          bias_label: FramingLabel
          left_percentage: number
          center_percentage: number
          right_percentage: number
          confidence: number
          framing_notes: string
          loaded_terms?: string[]
          disclaimer: string
          model: string
          embedding?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          article_id?: string
          summary?: string
          sentiment_score?: number
          sentiment_label?: SentimentLabel
          bias_label?: FramingLabel
          left_percentage?: number
          center_percentage?: number
          right_percentage?: number
          confidence?: number
          framing_notes?: string
          loaded_terms?: string[]
          disclaimer?: string
          model?: string
          embedding?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_analyses_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: true
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      logs: {
        Row: {
          id: string
          level: LogLevel
          scope: string
          message: string
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          level: LogLevel
          scope: string
          message: string
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          level?: LogLevel
          scope?: string
          message?: string
          metadata?: Json
          created_at?: string
        }
        Relationships: []
      }
      oxylabs_schedules: {
        Row: {
          id: string
          source_id: string
          /** 64-bit Oxylabs ID kept as a string */
          oxylabs_schedule_id: string
          cron_expression: string
          is_active: boolean
          next_run_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          source_id: string
          oxylabs_schedule_id: string
          cron_expression: string
          is_active?: boolean
          next_run_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          source_id?: string
          oxylabs_schedule_id?: string
          cron_expression?: string
          is_active?: boolean
          next_run_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "oxylabs_schedules_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: true
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      oxylabs_schedule_runs: {
        Row: {
          id: string
          schedule_id: string
          /** 64-bit Oxylabs IDs kept as strings */
          oxylabs_run_id: string
          oxylabs_job_id: string
          result_status: string
          processed_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          schedule_id: string
          oxylabs_run_id: string
          oxylabs_job_id: string
          result_status: string
          processed_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          schedule_id?: string
          oxylabs_run_id?: string
          oxylabs_job_id?: string
          result_status?: string
          processed_at?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "oxylabs_schedule_runs_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "oxylabs_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      get_pending_analysis_articles: {
        Args: { p_limit?: number; p_article_ids?: string[] }
        Returns: PendingAnalysisArticleRow[]
      }
      match_related_articles: {
        Args: { p_article_id: string; p_query_embedding: string; p_match_count?: number }
        Returns: RelatedArticleRow[]
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicTables = Database["public"]["Tables"]

type SourceRow = PublicTables["sources"]["Row"]
type ArticleInsert = PublicTables["articles"]["Insert"]
type ArticleAnalysisRow = PublicTables["article_analyses"]["Row"]
type ArticleAnalysisInsert = PublicTables["article_analyses"]["Insert"]
type LogRow = PublicTables["logs"]["Row"]
type LogInsert = PublicTables["logs"]["Insert"]
type OxylabsScheduleRow = PublicTables["oxylabs_schedules"]["Row"]
type OxylabsScheduleRunRow = PublicTables["oxylabs_schedule_runs"]["Row"]

export type {
  ArticleAnalysisInsert,
  ArticleAnalysisRow,
  ArticleInsert,
  ArticleRow,
  Database,
  FramingLabel,
  Json,
  LogInsert,
  LogLevel,
  LogRow,
  OxylabsScheduleRow,
  OxylabsScheduleRunRow,
  PendingAnalysisArticleRow,
  RelatedArticleRow,
  SentimentLabel,
  SourceRow,
}
