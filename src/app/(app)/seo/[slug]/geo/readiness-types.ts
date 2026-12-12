/** GEO Readiness & Pending Actions — shapes returned by the backend (services/geo/readiness.ts). */
/** "unknown": recorded by a finder (content gaps) when the evidence is unavailable; never set by hand. */
export type ReadinessStatus = "completed" | "in_progress" | "pending" | "blocked" | "scheduled" | "deferred" | "unknown"

export interface ReadinessItem {
  id: string
  key: string
  source: "derived" | "manual"
  area: string
  title: string
  priority: number
  status: ReadinessStatus
  statusDetail: string | null
  statusSince: string
  owner: { id: string; name: string } | null
  dueOn: string | null
  overdue: boolean
  nextAction: string | null
  nextActionIsDefault: boolean
  link: string | null
  board: { id: string; body?: string; isTask?: boolean; done?: boolean; assignee?: string | null; dueOn?: string | null; deleted?: boolean; missing?: true } | null
  note: string | null
  createdAt: string
  updatedBy: string | null
  updatedAt: string | null
}

export interface ReadinessData {
  version: string
  asOf: string
  summary: Record<ReadinessStatus, number>
  total: number
  overdue: number
  areas: string[]
  items: ReadinessItem[]
}

export interface ReadinessEvent {
  kind: "created" | "status" | "details" | "retired"
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  note: string | null
  actor: string
  at: string
}

export interface ReadinessDigest {
  version: string
  summary: Record<ReadinessStatus, number>
  total: number
  newUnresolved: Array<{ id: string; area: string; title: string; priority: number; status: ReadinessStatus; detail: string | null; dueOn: string | null; owner: string | null }>
  overdue: Array<{ id: string; area: string; title: string; priority: number; status: ReadinessStatus; detail: string | null; dueOn: string | null; owner: string | null }>
}
