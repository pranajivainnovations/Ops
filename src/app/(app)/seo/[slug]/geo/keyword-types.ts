/** Sprint 6F — Keyword & Content Intelligence (backend services/seo/keywords.ts, version kw-v1). */

export type Engine = "google" | "bing"
export type Language = "en" | "hi" | "hinglish" | "mixed" | "unknown"
export type Intent = "informational" | "commercial" | "transactional" | "navigational" | "b2b" | "unknown"

export interface Figures {
  clicks: number
  impressions: number
  ctr: number | null
  position: number | null
}

export interface PerformanceRow extends Figures {
  normalized: string
  queries: string[]
  branded: boolean
  language: Language
  languageSuggested: Language
  intent: Intent
  intentSuggested: Intent
  corrected: boolean
  topic: { key: string; text: string } | null
  previous: Figures | null
  pages: Array<{ url: string; impressions: number; clicks: number }>
  firstObserved: string | null
  lastObserved: string | null
  status: "no comparison" | "new" | "low data" | "rising" | "falling" | "steady"
  watch: { id: string; phrase: string } | null
}

export interface PerformanceView {
  version: string
  engine: Engine
  days: number
  state: "final" | "fresh"
  note?: string
  window: { from: string; to: string; prevFrom: string | null; prevTo: string | null } | null
  coverage?: { daysWithData: number; daysExpected: number | null; previousDaysWithData: number | null }
  totals?: { clicks: number; impressions: number; ctr: number | null; note: string }
  queryCount?: number
  rows: PerformanceRow[]
  notes?: string[]
}

export type WindowPerf = { state: "no data" } | { from: string; to: string; current: Figures | null; previous: Figures | null; state: string }

export interface WatchItem {
  id: string
  phrase: string
  normalized: string
  status: "active" | "archived"
  language: Language
  intent: Intent
  branded: boolean
  preferredUrl: string | null
  priority: number
  topic: string | null
  product: string | null
  goal: string | null
  notes: string | null
  owner_id: string | null
  origin: string
  aliases: Array<{ id: string; phrase: string }>
  firstObserved: string | null
  lastObserved: string | null
  availability: string
  performance: Record<Engine, Record<"7" | "28" | "90", WindowPerf>>
}

export interface Candidate {
  key: string
  phrase: string
  normalized: string
  source: "observed_search" | "observed_ai" | "internal_suggested" | "owner_supplied"
  engine?: Engine | null
  kind: string
  provenance: string
  date: string | null
  observed: (Figures & { previousImpressions?: number | null }) | null
  why: string
  language: Language
  intent: Intent
  branded: boolean
  targetPage: { url: string; confidence: "high" | "low"; matched: string[] } | null
  confidence: "high" | "medium" | "low"
  review: { decision: string; note: string | null; at: string; interventionId: string | null } | null
}

export interface DiscoverView {
  version: string
  days: number
  total: number
  candidates: Candidate[]
  notes: string[]
}

export interface ContentMapRow {
  normalized: string
  phrase: string
  branded: boolean
  intent: Intent
  language: Language
  engines: Partial<Record<Engine, { impressions: number; clicks: number }>>
  watched: boolean
  preferredUrl: string | null
  suggested: Array<{ url: string; confidence: "high" | "low"; matched: string[]; type: string }>
  landing: Array<{ url: string; impressions: number }>
  question: { key: string; text: string } | null
  status: string
  mismatch: boolean
}

export interface ClustersView {
  confirmed: Array<{ id: string; name: string; topicKey: string | null; hubUrl: string | null; members: string[]; status: string; impressions: Record<Engine, number> }>
  suggestions: Array<{ name: string; basis: string; topicKey: string | null; members: string[]; impressions: Record<Engine, number> }>
  notes: string[]
}

export interface LinksView {
  available: boolean
  note?: string
  crawledAt?: string | null
  links?: number
  suggestions: Array<{ target: string; targetTitle: string | null; inboundLinks: number; searchImpressions28d: number; anchor: string; anchorBasis: string; from: Array<{ url: string; title: string | null; shared: string[] }> }>
  notes?: string[]
}

export interface DecayView {
  available: boolean
  note?: string
  window?: { from: string; to: string; prevFrom: string; prevTo: string }
  pages: Array<{ url: string; before: Figures; after: Figures; change: number; label: string; context: { siteChange: number | null; season?: { before: string; after: string; note: string | null }; contentChanged: string | null; index: { verdict: string; coverage: string } | null; note: string | null } }>
  notes?: string[]
}

export interface OverlapView {
  available: boolean
  note?: string
  window?: { from: string; to: string }
  queries: Array<{ query: string; pages: Array<{ url: string; impressions: number; clicks: number; position: number | null }>; intended: string | null; intent: Intent; label: string }>
  notes?: string[]
}

export interface GapsView {
  available: boolean
  note?: string
  gaps: Array<{ question: { key: string; text: string }; competitors: Array<{ name: string; answers: number }>; citedUrls: string[]; quotes: string[]; ourPage: { url: string; confidence: string } | null; ownSiteCited: boolean; status: string }>
  notes?: string[]
}

export interface KeywordWeek {
  version: string
  engines: Array<
    | { engine: Engine; state: "no data"; note?: string }
    | {
        engine: Engine
        state: "observed"
        window: { from: string; to: string }
        coverage: { daysWithData: number }
        totals: { clicks: number; impressions: number }
        newQueries: Array<{ query: string; impressions: number }>
        watchMoves: Array<{ query: string; status: string; impressions: number; previous: number | null }>
      }
  >
  watchlist: number
  reviewCandidates: Array<{ phrase: string; kind: string; engine: Engine | null; why: string }>
  openCandidates: number
  seasonalAhead?: Array<{ from: string; to: string; hinduMonths: string[]; ritu: string; ideas: number; undecided: number }>
  contentGaps: number
  linkSuggestions: number | null
  improvements: Array<{ phrase: string; number: number; status: string }>
  caveats: string[]
}
