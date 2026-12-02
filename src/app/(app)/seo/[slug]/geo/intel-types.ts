/**
 * Shapes returned by the backend's Stage 3 intelligence (services/geo/intel/service.ts). Types only:
 * the server actions file may export nothing but async functions.
 */

export interface ScopeRun {
  runId: string
  provider: string
  mode: "api" | "app"
  model: string | null
  at: string
  answers: number
  label: string
  /** Slots whose counted answer came from a retry (the same in every view). */
  fromRetry?: number
  analysisId?: string | null
  rosterVersion?: number | null
  factBasis?: "contemporaneous" | "retrospective" | "none" | null
  snapshotVersion?: number | null
  analysedAt?: string | null
}

export interface Quote {
  requestId: string
  quote: string
  engine: string
  promptKey: string
}

export interface CompetitorRow {
  id: string
  name: string
  aliases: string[]
  domains: string[]
  status: "to_verify" | "active" | "inactive" | "rejected"
  category: string | null
  mentionedAnswers: number
  recommendedAnswers: number
  citedOnlyAnswers: number
  engines: string[]
  prompts: string[]
  quotes: Quote[]
}

export interface CompetitorMeta {
  approvedBy: string | null
  approvedAt: string | null
  evidence: string | null
  origin: string
  firstSeen: string | null
  lastSeen: string | null
  updatedBy: string | null
}

export interface DiscoveredName {
  name: string
  answers: number
  engines: string[]
  prompts: string[]
  domainHints: string[]
  quotes: Quote[]
  marketplace: boolean
  /** list / sentence = rules; ai = proposed by the optional AI extractor. */
  foundBy: string[]
  /** Suggested from the name and how the answers describe it (rules-v2); null when nothing says. */
  suggestedKind?: "direct" | "marketplace" | "service" | "publisher" | null
}

export interface ShareRow {
  key: string
  label: string
  answers: number
  own: { mentioned: number; recommended: number }
  competitors: Array<{ id: string; name: string; mentioned: number; recommended: number; ranks: number[] }>
  share: number | null
  candidateMentions: number
}

export interface CompetitorsData {
  runs: ScopeRun[]
  rosterVersion: number | null
  competitors: CompetitorRow[]
  discovered: DiscoveredName[]
  shares: Array<{ run: ScopeRun; rosterChanged: boolean; rows: ShareRow[] }>
  meta: Record<string, CompetitorMeta>
}

export interface AnalyseResult {
  results: Array<ScopeRun & { analysisId: string; created: boolean; counts: Record<string, number> }>
}

export interface SourceHost {
  host: string
  label: string
  labelSet: boolean
  labelNote: string | null
  competitor: string | null
  citedAnswers: number
  citationOccurrences: number
  retrievedOnlyAnswers: number
  textLinkAnswers: number
  engines: string[]
  prompts: string[]
  categories: string[]
  pages: Array<{ key: string; href: string | null; title: string | null; citedAnswers: number; occurrences: number; retrievedOnlyAnswers: number }>
  answers: Array<{ requestId: string; engine: string; promptKey: string; cited: boolean }>
}

export interface SourcesData {
  runs: ScopeRun[]
  answers: number
  citingAnswers: number
  labels: Array<{ label: string; answers: number }>
  hosts: SourceHost[]
}

export interface FactRow {
  id: string
  key: string
  type: string
  label: string
  value: string
  scope: string | null
  keywords: string[]
  status: "verified" | "needs_evidence" | "retired"
  asOf: string | null
  sourceUrl: string | null
  sourceNote: string | null
  origin: string
  updatedBy: string | null
  updatedAt: string
}

export interface FactsData {
  facts: FactRow[]
  snapshots: Array<{ id: string; version: number; note: string | null; approvedBy: string; approvedAt: string; facts: number }>
  changedSinceSnapshot: boolean
}

export interface ClaimRow {
  id: string
  foundBy: "rules" | "ai"
  requestId: string
  runId: string
  engine: string
  promptKey: string
  claimType: string
  quote: string
  normalized: string
  factKey: string | null
  factValue: string | null
  autoVerdict: string
  verdict: string
  reason: string
  severity: "high" | "medium" | "low"
  factBasis: string | null
  snapshotVersion: number | null
  review: { verdict: string; rationale: string; evidenceUrl: string | null; by: string; at: string } | null
}

export interface ClaimsData {
  runs: ScopeRun[]
  claims: ClaimRow[]
}

export interface OppEvidence {
  answers: Array<{ requestId: string; runId: string; provider: string; mode: string; promptKey: string; excerpt: string; verdict: string | null }>
  sources: Array<{ host: string; label: string; answers: number; urls: string[] }>
  pages?: Array<{ url: string; title: string | null; matched: string[]; indexable: boolean; pageType?: string; confidence?: number }>
  /** opps-v2: which measurement the task comes from. Older tasks have none (they mixed both). */
  cohort?: "api" | "app"
  competitors?: Array<{ name: string; answers: number }>
  claims?: Array<{ claimId: string; requestId: string; quote: string; verdict: string; reason: string }>
  contrast?: Array<{ requestId: string; runId: string; provider: string; mode: string; promptKey: string; excerpt: string; verdict: string | null; cited: string[] }>
}

export interface Opportunity {
  id: string
  ruleKey: string
  promptKeys: string[]
  category: string | null
  gapType: string
  targetKind: string
  targetUrl: string | null
  title: string
  action: string
  rationale: string
  humanCheck: string | null
  evidence: OppEvidence
  priority: 1 | 2 | 3
  status: "proposed" | "approved" | "rejected" | "deferred"
  current: boolean
  generatedAt: string
  decidedBy: string | null
  decidedAt: string | null
  decisionNote: string | null
  /** Week-by-week tracking (absent from a backend older than the tracking migration). */
  tracking?: {
    firstWindow: string | null
    lastWindow: string | null
    weeks: number
    weekList: string[]
    clearedWindow: string | null
    clearedReason: "not_found" | "rules_changed" | null
    evidenceRecords: number
  }
}

export interface AiSettings {
  enabled: boolean
  provider: "openai"
  model: string
  monthlyCapUsd: number
  runCapUsd: number
  maxOutputTokens: number
}

export interface AiPreview {
  ok: boolean
  blockers: string[]
  enabled: boolean
  runId: string
  answers: number
  model: string
  maxCost: number
  caps: { run: number; month: number; siteMonth: number }
  held: { extractionMonth: number; siteMonth: number }
  priceCheckedOn: string | null
  promptVersion: string
}

export interface AiExtraction {
  id: string
  runId: string
  status: string
  answers: number
  succeeded: number
  rejectedItems: number
  maxCost: number
  cost: number | null
  model: string
  createdBy: string
  createdAt: string
  finishedAt: string | null
}
