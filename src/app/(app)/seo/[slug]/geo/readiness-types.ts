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

/**
 * The words people see for each status (renamed 13 Dec 2026 for plain language; the stored values
 * are unchanged). Old names in brackets in the handbook glossary.
 */
export const READINESS_LABEL: Record<ReadinessStatus, string> = {
  blocked: "Waiting on someone",
  pending: "Needs doing",
  unknown: "Can’t check yet",
  in_progress: "Doing now",
  scheduled: "Planned",
  deferred: "Parked",
  completed: "Done",
}

/**
 * How the To-do list reads (owner, 13 Dec 2026): decisions first, then what someone can act on now,
 * each with its next step; then what waits on others, what is planned, what can't be checked yet,
 * what is parked, and what is done. Display order only: the backend's own order is unchanged.
 */
export type TodoGroup = "decide" | "do" | "waiting" | "planned" | "unknown" | "parked" | "done"

export const TODO_GROUPS: Array<{ key: TodoGroup; label: string }> = [
  { key: "decide", label: "Decisions needed" },
  { key: "do", label: "Ready to act on" },
  { key: "waiting", label: "Waiting on someone" },
  { key: "planned", label: "Planned" },
  { key: "unknown", label: "Can’t check yet" },
  { key: "parked", label: "Parked" },
  { key: "done", label: "Done" },
]

/** A next step that asks someone to choose, rather than to do. */
const DECISION = /^(decide|confirm|approve|choose|agree)\b/i

export function todoGroup(i: Pick<ReadinessItem, "status" | "title" | "nextAction">): TodoGroup {
  if (i.status === "completed") return "done"
  if (i.status === "deferred") return "parked"
  if (i.status === "scheduled") return "planned"
  if (i.status === "unknown") return "unknown"
  if (DECISION.test(i.nextAction?.trim() ?? "") || /\bdecision\b/i.test(i.title)) return "decide"
  return i.status === "blocked" ? "waiting" : "do"
}

const RANK = Object.fromEntries(TODO_GROUPS.map((g, n) => [g.key, n])) as Record<TodoGroup, number>

/** Decisions, then actionable work; overdue first within a group, then priority. */
export function sortTodo<T extends ReadinessItem>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      RANK[todoGroup(a)] - RANK[todoGroup(b)] ||
      Number(b.overdue) - Number(a.overdue) ||
      a.priority - b.priority ||
      a.area.localeCompare(b.area) ||
      a.title.localeCompare(b.title)
  )
}
