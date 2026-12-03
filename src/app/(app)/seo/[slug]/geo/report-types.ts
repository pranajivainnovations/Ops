/** Shapes returned by the backend for Topics (3C), the weekly report and alerts (3F). */

export type CoverageClass = "covered" | "authority_gap" | "indexing_issue" | "unverified_match" | "missing_information"

export interface QuestionCoverage {
  key: string
  text: string
  category: string
  branded: boolean
  intent: "brand" | "product_purchase" | "ingredient_comparison" | "ritual" | "corporate_workshop" | "gifting"
  observed: Array<{ provider: string; status: "reported" | "not_reported" | "na"; queries: string[] }>
  search: Array<{ source: "google" | "bing"; query: string; clicks: number; impressions: number }>
  page: { url: string; title: string | null; confidence: number; matched: string[]; pageType: string; strong: boolean } | null
  alternatives: Array<{ url: string; confidence: number }>
  queryPages: Array<{ query: string; url: string | null; confidence: number | null }>
  indexing: string | null
  citedBy: string[]
  answered: number
  class: CoverageClass
}

export interface CoverageView {
  version: string
  observations: Array<{ runId: string; label: string; window: string }>
  pagesWithContent: number
  pages: number
  questions: QuestionCoverage[]
  unmatchedSearch: Array<{ source: "google" | "bing"; query: string; clicks: number; impressions: number }>
}

export interface Rate {
  num: number
  den: number
  pct: number | null
}

export interface ObsMetrics {
  coverage: Rate
  search: Rate
  branded: { mention: Rate; citation: Rate }
  nonBranded: { mention: Rate; citation: Rate }
  usable: number
}

export interface WeeklyEngine {
  provider: string
  latest: { runId: string; window: string; purpose: string; metrics: ObsMetrics; cost: { held: number; reconciled: boolean }; cohortBreak: string[] } | null
  previous: { runId: string; window: string; metrics: ObsMetrics } | null
  sources: { added: string[]; lost: string[]; comparable: boolean } | null
}

export interface SearchWeek {
  through: string
  clicks: number
  impressions: number
  prevClicks: number | null
  prevImpressions: number | null
}

export interface AlertRow {
  id: string
  kind: string
  severity: "info" | "warning" | "critical"
  title: string
  status: "open" | "acknowledged" | "resolved"
  firstSeen: string
  lastSeen: string
  occurrences: number
  resolvedAt: string | null
  resolvedBy: string | null
  note: string | null
}

export interface AlertThresholds {
  priceMaxAgeDays: number
  connectorLagDays: number
  crawlerSilentHours: number
  crawlerDropPct: number
  crawlerMinWeekly: number
  seoScoreDrop: number
  visibilityPoints: number
}

export interface AlertsView {
  settings: { enabled: boolean; thresholds: AlertThresholds; enabledBy: string | null; enabledAt: string | null }
  preview: Array<{ key: string; kind: string; severity: AlertRow["severity"]; title: string }> | null
  alerts: AlertRow[]
}

export interface WeeklyReport {
  version: string
  asOf: string
  engines: WeeklyEngine[]
  competitors: { approved: number }
  coverage: { classes: Partial<Record<CoverageClass, number>>; gaps: Array<{ key: string; class: CoverageClass; page: string | null }>; observedQueries: number }
  facts: { needReview: number; conflicts: number }
  search: { google: SearchWeek | null; bing: SearchWeek | null }
  crawlers: { countingSince: string | null; recent: number; prev: number | null; families: Array<{ family: string; recent: number; prev: number | null }> }
  freshness: { pages: number; assessed: number; stale: number; unknownDate: number; dateWithoutChange: number; changeWithoutDate: number; recrawlPending: number; aiNotSinceChange: number; factsToReview: number }
  proposals: Array<{ id: string; title: string; priority: number; status: string; gapType: string; weeks: number | null; cohort: string }>
  alerts: Array<{ severity: AlertRow["severity"]; title: string; status: string }> | null
  alertPreview: Array<{ severity: AlertRow["severity"]; title: string }> | null
  /** Absent on reports frozen before connection readiness was added. */
  connections?: SearchConnection[]
  /** Sprint 4; absent on reports frozen before it. */
  improvements?: import("./intervention-types").ImprovementsDigest
  /** Sprint 5E; absent on reports frozen before it. No overall score on purpose. */
  externalAuthority?: import("./authority-types").ExternalAuthority
  /** Readiness (weekly-v3); absent on reports frozen before it. */
  readiness?: import("./readiness-types").ReadinessDigest
  blockers: string[]
}

export type ConnectionState = "not_configured" | "not_verified" | "off" | "awaiting_first_import" | "failing" | "ready"
export interface SearchConnection {
  source: "google" | "bing"
  state: ConnectionState
  note: string
  lastImport: string | null
  dataThrough: string | null
}

export interface WeeklySnapshotRow {
  id: string
  revision: number
  asOf: string
  reason: string | null
  createdBy: string
  createdAt: string
}
