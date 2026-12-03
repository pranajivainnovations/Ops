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
  brief: Partial<Brief>
  closeDecision: "kept" | "extended" | "revisit" | "rolled_back" | "withdrawn" | null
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

/* ── 4A–4E ───────────────────────────────────────────────────────────────────────────────────── */

export interface Brief {
  intents: Array<{ key: string; intent: string; question: string }>
  coverage: Array<{ key: string; class: string | null; page: string | null }>
  evidence: { opportunities: number; answers: number; byCohort: Record<string, number>; engines: string[] }
  benefit: string
  editorial: string[]
  checklist: string[]
  metrics: string[]
  decisionNeeded: string | null
  /** 5D — outside work: the channel, who it is useful to, and the signal that would show it happened. */
  external?: { channel: string; audience: string; signal: string; hosts: string[] }
}

export interface Proposal {
  key: string
  actionType: ActionType
  suggestedAction: ActionType
  priority: number
  target: string | null
  noConfidentPage: boolean
  sprint5: boolean
  promptKeys: string[]
  title: string
  reuse: { id: string; number: number; title: string } | null
  decisionNeeded: string | null
  opportunities: Array<{ id: string; title: string; promptKeys: string[]; cohort: "api" | "app"; status: string; gapType: string; weeks: number; answers: number }>
  counts: { api: number; app: number }
  brief: Brief
}

export interface ProposalsView {
  version: string
  proposals: Proposal[]
  alreadyLinked: Array<{ opportunityId: string; promptKeys: string[]; improvement: { id: string; number: number } }>
  opportunities: number
}

export interface RefsView {
  refs: {
    research: Array<{ key: string; title: string }>
    website: Array<{ key: string; refKind: string; value: string; url: string | null }>
    cms: Array<{ key: string; type: string; slug: string | null; title: string; url: string | null; live: { rev?: string; updatedAt?: string; changedSinceLink?: boolean; unpublished?: boolean; unavailable?: boolean } }>
    catalogue: Array<{ key: string; handle: string; title: string; live: { status?: string; title?: string; missing?: boolean } }>
    board: Array<{ key: string; title: string; live: { done?: boolean; assignee?: string | null; dueOn?: string | null; missing?: boolean } }>
    presence?: Array<{ key: string; title: string; channel?: string; statusAtLink?: string; live: { title?: string; status?: string; lastVerifiedAt?: string | null; missing?: boolean } }>
  }
  suggestions: Array<{ kind: "cms" | "catalogue"; label: string; input: Record<string, string> }>
}

export type CheckState = "pass" | "fail" | "awaiting" | "na"
export interface Checks {
  live: boolean
  note?: string
  changeAt?: string
  rolledBack?: boolean
  revision?: string | null
  deploys?: Array<{ kind: string; value: string; url: string | null }>
  pages?: Array<{ url: string; checks: Record<string, { state: CheckState; detail: string }>; cms: Array<{ id: string; state: CheckState; detail: string }>; indexNow: { at: string; ok: boolean } | null; checkedAt: string | null }>
  summary?: CheckState
  stages?: {
    implemented: { at: string | null }
    verified: { at: string | null }
    indexed: Array<{ url: string; state: "not_seen" | "indexed_after_change" | "indexed_before_change" | "not_indexed"; inspectedAt: string | null; lastCrawl: string | null; coverage: string | null }>
    cited: { at: string | null; provider?: string; observationsSinceChange?: number; note?: string }
  }
}

export type Label = "improved" | "unchanged" | "worse" | "mixed" | "insufficient"
export interface Rate {
  num: number
  den: number
}
export interface ObsSummary {
  runId: string
  model: string
  window: string | null
  citesTarget: Rate
  ownDomainOnly: Rate
  citesOwnSite: Rate
  brandNamed: Rate
  claims: { conflict: number; needsReview: number } | null
}
export interface SearchSide {
  from: string
  to: string
  daysWithData: number
  clicks: number
  impressions: number
  position: number | null
}
export interface Ga4Side {
  from: string
  to: string
  daysWithData: number
  sessions: number
  engagedSessions: number
  keyEvents: number
  purchases: number
  aiAssistantSessions: number
}
export interface ImpactWindow {
  window: number
  live: boolean
  changeAt?: string
  due?: string
  search?: Record<"google" | "bing", { finalThrough: string | null; complete: boolean; pages: Array<{ url: string; before: SearchSide; after: SearchSide; label: Label; why: string | null }> }>
  /** 6D: GA4 landing-page sessions (impact-v2). Absent in snapshots frozen before it existed. */
  analytics?: { finalThrough: string | null; definition: string; pages: Array<{ url: string; path: string; before: Ga4Side; after: Ga4Side; label: Label; why: string | null }> }
  geo?: Array<{ provider: string; before: ObsSummary | null; after: ObsSummary | null; label: Label; why: string | null }>
  consumerAppCapturesSinceChange?: number
  pages?: Array<{ url: string; index: { before: { verdict?: string; coverage?: string } | null; after: { verdict: string | null; coverage: string | null; inspectedAt: string } | null }; crawlerVisits: { before: number; after: number; label: Label } }>
  overlaps?: Array<{ number: number; title: string }>
  blockers?: string[]
  note?: string
}
export interface ImpactView {
  windows: ImpactWindow[]
  frozen: Array<{ milestone: string; revision: number; asOf: string; sha256: string; reason: string | null; createdAt: string; body: ImpactWindow }>
}

export interface ImprovementsDigest {
  open: number
  recentlyLive: Array<{ number: number; title: string; implementedAt: string; verified: boolean }>
  followUps: Array<{ number: number; title: string; items: string[] }>
  outcomes: Array<{ number: number; title: string; milestone: string; labels: { search: Record<string, Label[]>; geo: Record<string, Label>; crawlers: Label[] } }>
}
