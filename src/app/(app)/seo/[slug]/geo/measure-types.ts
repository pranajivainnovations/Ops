/** Sprint 3A–3B shapes returned by the backend (/ops/geo): schedule, trends, accuracy checks. Plain data. */

export interface WindowSpec {
  weekday: number
  localTime: string
  timezone: string
  windowHours: number
}

export interface ScopeEngine {
  provider: string
  model: string
  searchMode: string
  maxReservationUsd: number
}

export interface ScheduleRow {
  id: string
  version: number
  spec: WindowSpec
  scope: { engines: ScopeEngine[]; questions: Array<{ key: string; version: number }>; repeats: 1 }
  scopeHash: string
  geminiLimitationAccepted: boolean
  enabled: boolean
  enabledBy: string | null
  enabledAt: string | null
  disabledReason: string | null
  disabledAt: string | null
  supersededAt: string | null
  createdBy: string
  createdAt: string
}

export interface ProjectionRow {
  window: string
  month: string
  provider: string
  status: "ok" | "budget_blocked" | "run_cap" | "sent" | "settled"
  reservation: number
  heldBefore: number
  heldPeak: number
  heldAfter: number
  expectedCost: number
  note: string | null
}

export interface Projection {
  spec: WindowSpec
  monthlyCap: number
  runCap: number
  currentMonth: string
  currentHeld: number
  expected: Array<{ provider: string; cost: number; basis: string; fromRun: string | null }>
  rows: ProjectionRow[]
  notes: string[]
}

export interface Readiness {
  provider: string
  kind: "ok" | "budget" | "duplicate" | "block"
  reasons: string[]
  warnings: string[]
  maxCost: number
}

export interface Dispatch {
  id: string
  version: number
  window: string
  windowStart: string
  provider: string
  model: string
  state: string
  reason: string | null
  runId: string | null
  runStatus: string | null
  runCost: number | null
  updatedAt: string
}

interface Win {
  key: string
  start: string
  end: string
}

export interface ScheduleView {
  schedule: ScheduleRow | null
  versions: Array<{ version: number; enabled: boolean; createdAt: string; createdBy: string; supersededAt: string | null; disabledReason: string | null }>
  defaults: WindowSpec
  currentWindow: Win & { open: boolean }
  nextWindow: Win
  nextDue: Win | null
  lastRun: { window: string; provider: string; runId: string; at: string } | null
  lastSuccess: { window: string; provider: string; runId: string; at: string } | null
  dispatches: Dispatch[]
  readiness: Readiness[]
  geminiBilled: boolean
  projection: Projection | null
  engines: string[]
}

export interface Rate {
  num: number
  den: number
  pct: number | null
}

export interface Block {
  mention: Rate
  citation: Rate
  review: number
  otherMeaning: number
  absent: number
}

export interface Observation {
  runId: string
  retryRunIds: string[]
  purpose: string
  window: string
  at: string
  status: string
  cohort: Record<string, string | number | null>
  cohortBreak: string[]
  metrics: Block & {
    version: string
    planned: number
    usable: number
    coverage: Rate
    branded: Block
    nonBranded: Block
    search: Rate
    searchUnknown: number
    protocolMismatch: number
    gaps: Record<string, number>
  }
  fromRetry: number
  intel: {
    analysed: number
    extractor: string | null
    rosterVersion: number | null
    factSnapshotVersion: number | null
    factBasis: string | null
    recommendation: { branded: Rate; nonBranded: Rate }
    share: { own: number; competitors: number; pct: number | null; approved: number }
    claims: { conflict: number; needsReview: number }
  } | null
  cost: { reserved: number; held: number; costV1: number | null; costV2: number | null; reconciled: boolean; reason: string | null }
  capabilities: { searchForcing: boolean | null; searchCountReported: boolean | null; searchCeilingEnforced: boolean | null }
}

export interface TrendsView {
  version: string
  asOf: string
  metricsVersion: string
  engines: Array<{ provider: string; observations: Observation[]; latestValid: string | null }>
  excluded: { captures: number; other: Array<{ purpose: string; n: number }> }
}

export interface TrendSnapshot {
  id: string
  revision: number
  asOf: string
  versions: Record<string, string | number | null>
  sha256: string
  reason: string | null
  createdBy: string
  createdAt: string
}

export interface ValidationItem {
  key: string
  kind: "mention" | "page" | "answer"
  requestId?: string
  runId?: string
  provider?: string
  promptKey: string
  question?: string
  name?: string
  entityType?: string
  quote?: string | null
  target?: string | null
  confidence?: number | null
  label: { verdict: string; correct_value: string | null; note: string | null; labelled_by: string; labelled_at: string } | null
}

export interface ValidationReport {
  id: string
  name: string
  runIds: string[]
  closedAt: string | null
  createdAt: string
  summary: {
    extractor: string
    generator: string
    mentions: Record<string, number>
    precision: Rate
    recall: Rate
    pages: Record<string, number>
    pageAccuracy: Rate
  }
  unlabelled: { mentions: number; pages: number }
  items: ValidationItem[]
  missed: Array<{ key: string; name: string; note: string | null; by: string; at: string }>
  notes: Array<{ itemKey: string; verdict: string; value: string | null; note: string }>
}

export interface ValidationSetRow {
  id: string
  name: string
  runIds: string[]
  extractor: string
  items: number
  createdAt: string
  closedAt: string | null
}
