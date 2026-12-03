/** Sprint 4 improvements (interventions), as the backend returns them (/ops/geo). Types only. */

export type ActionType = "content" | "factual" | "technical" | "catalogue" | "internal_links" | "external_authority" | "marketplace" | "social" | "business_decision"
export type InterventionStatus = "proposed" | "approved" | "in_progress" | "implemented" | "verified" | "closed"

export interface Intervention {
  id: string
  number: number
  title: string
  actionType: ActionType
  priority: number
  status: InterventionStatus
  targets: string[]
  promptKeys: string[]
  plan: string | null
  expectedOutcome: string | null
  ownerId: string | null
  targetDate: string | null
  implementedAt: string | null
  changeSummary: string | null
  revision: string | null
  affectedUrls: string[]
  verifiedAt: string | null
  rolledBackAt: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
  overlapsWith: number[]
}

export interface InterventionRow extends Intervention {
  opportunities: number
  baseline: { revision: number; retrospective: boolean; asOf: string } | null
}

export interface InterventionsView {
  interventions: InterventionRow[]
  byOpportunity: Record<string, Array<{ id: string; number: number; status: InterventionStatus }>>
}

export interface LinkedOpportunity {
  id: string
  ruleKey: string
  title: string
  status: string
  current: boolean
  priority: number
  gapType: string
  targetUrl: string | null
  promptKeys: string[]
  cohort: "api" | "app"
  linkedAt: string | null
  unlinkedAt: string | null
}

export interface InterventionEvent {
  kind: string
  from: string | null
  to: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  note: string | null
  actor: string
  at: string
}

export interface Window {
  from: string
  to: string
  daysWithData: number
  clicks: number
  impressions: number
  ctr: number | null
  position: number | null
}

export interface SnapshotAnswer {
  requestId: string
  promptKey: string
  promptVersion: number
  branded: boolean
  state: string
  usable: boolean
  brandNamed: boolean | null
  citesOwnSite: boolean | null
  citesTarget: boolean | null
  ownDomainOnly: boolean | null
  fromRetry: boolean
}

export interface SnapshotObservation {
  cohort: "api" | "app"
  provider: string
  model: string
  searchPolicy: string | null
  runId: string
  window: string | null
  at: string
  counts: { answers: number; planned: number; brandNamed: number; citesOwnSite: number; citesTarget: number; ownDomainOnly: number }
  answers: SnapshotAnswer[]
}

export interface SnapshotPage {
  url: string
  check: { status: number | null; inSitemap: boolean | null; title: string | null; canonical: string | null; robots: string | null; words: number | null; contentSha256: string | null; declaredModified: string | null; checkedAt: string | null } | null
  contentVersion: { sha256: string; title: string | null; words: number | null; since: string | null; trackedSince: string | null } | null
  googleIndex: { inspectedAt: string | null; verdict: string | null; coverage: string | null; lastCrawl: string | null; error: string | null } | null
  indexNow: { inSitemap: boolean | null; lastmod: string | null; state: string | null; lastSent: string | null } | null
  crawlers: { window: { from: string; to: string }; verifiedVisits: Array<{ family: string; visits: number; lastDay: string }> }
}

export type SearchSource =
  | { available: false; reason: string }
  | { available: true; finalThrough: string; note: string; pages: Array<{ url: string; windows: Record<"d28" | "d14" | "d7", Window>; topQueries: Array<{ query: string; clicks: number; impressions: number }> | null }> }

export interface SnapshotBody {
  asOf: string
  capturedAt: string
  targets: string[]
  promptKeys: string[]
  pages: SnapshotPage[]
  search: { google: SearchSource; bing: SearchSource }
  geo: { observations: SnapshotObservation[]; note: string }
}

export interface Snapshot {
  id: string
  milestone: "baseline" | "verification" | "day7" | "day14" | "day28"
  revision: number
  retrospective: boolean
  asOf: string
  body: SnapshotBody
  sha256: string
  reason: string | null
  createdBy: string
  createdAt: string
}

export interface InterventionDetail {
  intervention: Intervention
  opportunities: LinkedOpportunity[]
  events: InterventionEvent[]
  snapshots: Snapshot[]
}
