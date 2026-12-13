/**
 * Product Growth workspace (Sprint 8 Phase F) — one product's work in one list.
 *
 * Nothing here is stored. Every row is read from the record that already owns it, and its link goes
 * back to that record's own editor, which stays the only place it changes:
 *
 *   catalogue    readiness checks worked out from the product (lib/pranajiva/readiness.ts)
 *   visibility   Search & AI signals (Phase D, lib/pranajiva/visibility.ts)
 *   readiness    the GEO readiness list (geo.readiness_items): owner, due date, next action
 *   links        ingredient-link changes and who decided them (pranajiva.ingredient_link_changes)
 *   improvement  the improvements register (geo.interventions): approval, baseline, outcome reviews
 *
 * A held product (pranajiva.product_controls.save_hold) shows every page-changing item as Deferred
 * with the hold's own words. Measurement of a change already live is not deferred: it keeps going.
 * Missing evidence and overdue reviews are rows of their own, never a silent blank.
 *
 * Pure and dependency-free (type imports only) so it runs under node --test.
 */

import type { Readiness } from "./readiness"
import type { Signal } from "./visibility"

/** The improvement register's comparison windows (backend intervention-impact.ts WINDOWS); 28 is the review default. */
export const REVIEW_WINDOWS = [7, 14, 28] as const

export type Source = "catalogue" | "visibility" | "readiness" | "links" | "improvement"
export type Stage = "finding" | "assigned" | "awaiting_approval" | "approved" | "published" | "reviewed" | "deferred" | "closed"
export type EvidenceState = "current" | "missing" | "stale" | "delayed"

export const STAGE_LABEL: Record<Stage, string> = {
  finding: "Found — no owner yet",
  assigned: "Assigned",
  awaiting_approval: "Awaiting approval",
  approved: "Approved — not yet live",
  published: "Live — measuring",
  reviewed: "Outcome reviewed",
  deferred: "Deferred",
  closed: "Closed",
}

/** Display order: what needs a person first, held and finished work last. */
const STAGE_ORDER: Stage[] = ["finding", "assigned", "awaiting_approval", "approved", "published", "reviewed", "deferred", "closed"]

export interface Approval {
  what: string
  by: string
  at: string
}

export interface WorkItem {
  /** Stable across refreshes: source + the record's own id or key. */
  key: string
  source: Source
  issue: string
  evidence: string[]
  evidenceState: EvidenceState
  owner: string | null
  stage: Stage
  status: string
  nextAction: string
  outcome: string | null
  /** The record's own editor. */
  link: string
  history: Approval[]
  /** The product hold this row is waiting on, when Deferred because of it. */
  heldBy: string | null
}

/* ── Input shapes (a narrow view of what each loader already returns) ─────────────────────────── */

export interface GeoReadinessRow {
  id: string
  key: string
  area: string
  title: string
  status: "completed" | "in_progress" | "pending" | "blocked" | "scheduled" | "deferred" | "unknown"
  statusDetail: string | null
  owner: { id: string; name: string } | null
  dueOn: string | null
  overdue: boolean
  nextAction: string | null
  link: string | null
}

export interface LinkChangeRow {
  id: string
  action: string
  guide: string
  state: "draft" | "approved" | "rejected" | "withdrawn"
  proposedBy: string
  proposedAt: string
  decidedBy: string | null
  decidedAt: string | null
  decisionNote: string | null
  selfApproved: boolean | null
}

export interface ImprovementEvent {
  kind: string
  from: string | null
  to: string | null
  note: string | null
  actor: string
  at: string
}

export interface ImprovementSnapshot {
  milestone: "baseline" | "verification" | "day7" | "day14" | "day28"
  revision: number
  retrospective: boolean
  asOf: string
  /** For day windows: the frozen comparison (backend ImpactWindow). */
  body: unknown
}

export interface ImprovementRow {
  id: string
  number: number
  title: string
  status: "proposed" | "approved" | "in_progress" | "implemented" | "verified" | "closed"
  targets: string[]
  ownerId: string | null
  implementedAt: string | null
  verifiedAt: string | null
  rolledBackAt: string | null
  closeDecision: string | null
  expectedOutcome: string | null
  events: ImprovementEvent[]
  snapshots: ImprovementSnapshot[]
}

/** null for a source means it could not be read: that is shown, never treated as "nothing to do". */
export interface WorkspaceInput {
  siteUrl: string
  /** OPS path of the site's GEO screens, e.g. /seo/pranajiva/geo */
  geoBase: string
  product: { id: string; handle: string; title: string; priority: string; hold: string | null }
  /** Ingredient guides this product links to (active links). */
  guides: string[]
  catalogue: Readiness | null
  visibility: Signal[] | null
  geoReadiness: GeoReadinessRow[] | null
  linkChanges: LinkChangeRow[] | null
  /** What the approved links render on public pages: renderLinks() from ingredient-links.ts (the storefront's
   *  own rules, holds included). null = the registry could not be read, so the live state is unknown. */
  rendered: Map<string, string[]> | null
  improvements: ImprovementRow[] | null
  /** ops user id → name, for owners and actors. */
  people: Record<string, string>
}

export interface Workspace {
  items: WorkItem[]
  counts: Record<Stage, number>
  /** Sources that could not be read, by name. */
  unavailable: string[]
  evidenceGaps: number
  held: boolean
}

/* ── Helpers ──────────────────────────────────────────────────────────────────────────────────── */

const day = (iso: string) => iso.slice(0, 10)
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
/** IST calendar day of an instant: the register's windows are counted in IST days. */
const istDay = (iso: string) => new Date(Date.parse(iso) + 5.5 * 36e5).toISOString().slice(0, 10)
const norm = (u: string) => u.trim().toLowerCase().replace(/[?#].*$/, "").replace(/\/+$/, "")

function who(people: Record<string, string>, idOrName: string | null): string | null {
  if (!idOrName) return null
  return people[idOrName] ?? idOrName
}

/** The labels inside one frozen comparison window, as plain words: "search improved · AI answers insufficient". */
export function outcomeWords(body: unknown): string {
  type Labelled = { label?: string }
  const b = (body ?? {}) as {
    search?: { google?: { pages?: Labelled[] }; bing?: { pages?: Labelled[] } }
    analytics?: { pages?: Labelled[] }
    geo?: Labelled[]
  }
  const parts: string[] = []
  const pick = (labels: Array<string | undefined>) => {
    const set = [...new Set(labels.filter((l): l is string => !!l))]
    if (!set.length) return null
    if (set.length === 1) return set[0]
    return set.includes("insufficient") && set.length === 2 ? set.find((l) => l !== "insufficient")! + " (partly insufficient)" : "mixed"
  }
  const search = pick([...(b.search?.google?.pages ?? []), ...(b.search?.bing?.pages ?? [])].map((p) => p.label))
  if (search) parts.push(`search ${search}`)
  const visits = pick((b.analytics?.pages ?? []).map((p) => p.label))
  if (visits) parts.push(`site visits ${visits}`)
  const ai = pick((b.geo ?? []).map((g) => g.label))
  if (ai) parts.push(`AI answers ${ai}`)
  return parts.length ? parts.join(" · ") : "no comparable data in the window"
}

/* ── Per-source rows ──────────────────────────────────────────────────────────────────────────── */

function catalogueItems(i: WorkspaceInput, hold: string | null): WorkItem[] {
  const r = i.catalogue!
  const editor = (anchor: string | null) => `/pranajiva/catalogue/${i.product.id}${anchor ? `#${anchor}` : ""}`
  const out: WorkItem[] = []
  for (const f of [...r.blockers, ...r.improvements, ...r.unknown]) {
    const missing = f.kind === "unknown"
    const deferred = !missing && !!hold
    out.push({
      key: `catalogue:${f.key}`,
      source: "catalogue",
      issue: `${f.kind === "blocker" ? "Blocker" : missing ? "Not checked" : "Improvement"}: ${f.reason}${f.variant ? ` (${f.variant})` : ""}`,
      evidence: [f.source],
      evidenceState: missing ? "missing" : "current",
      owner: null,
      stage: deferred ? "deferred" : "finding",
      status: deferred ? "Deferred — product held" : missing ? "Evidence missing" : STAGE_LABEL.finding,
      nextAction: deferred ? "Wait for the hold to be released; then fix it in the editor." : missing ? "Restore the evidence source, then re-check." : `Fix in ${f.where.label}.`,
      outcome: null,
      link: editor(f.where.anchor),
      history: [],
      heldBy: deferred ? hold : null,
    })
  }
  return out
}

function visibilityItems(i: WorkspaceInput, hold: string | null): WorkItem[] {
  const out: WorkItem[] = []
  for (const s of i.visibility!) {
    for (const c of s.cells) {
      if (c.status === "ok") continue
      const missing = c.status === "unknown" || c.status === "not_connected"
      const deferred = !missing && !!hold
      out.push({
        key: `visibility:${s.key}:${c.offer ?? "page"}`,
        source: "visibility",
        issue: `${s.label}${c.offer ? ` (${c.offer})` : ""}: ${c.headline}`,
        evidence: [`${c.source} · ${c.checkedAt ? `checked ${day(c.checkedAt)}` : "never checked"}`, ...c.evidence.slice(0, 3)],
        evidenceState: missing ? "missing" : "current",
        owner: null,
        stage: deferred ? "deferred" : "finding",
        status: deferred ? "Deferred — product held" : c.status === "not_connected" ? "Source not connected" : missing ? "Evidence missing" : STAGE_LABEL.finding,
        nextAction: deferred
          ? "Page changes wait for the hold review; keep watching the signal."
          : c.status === "not_connected"
            ? "Connection deferred by the owner; nothing to do until it is connected."
            : missing
              ? "Restore the evidence source, then re-check."
              : "Review the evidence and propose an improvement.",
        outcome: null,
        link: `/pranajiva/catalogue/${i.product.id}#visibility`,
        history: [],
        heldBy: deferred ? hold : null,
      })
    }
  }
  return out
}

/** Readiness items that are about this product: its handle or id in key, title or link, or a content gap on one of its guides. */
export function readinessForProduct(rows: GeoReadinessRow[], product: { id: string; handle: string }, guides: string[]): GeoReadinessRow[] {
  const gs = new Set(guides)
  return rows.filter((r) => {
    const hay = `${r.key} ${r.title} ${r.link ?? ""}`.toLowerCase()
    if (hay.includes(product.handle.toLowerCase()) || hay.includes(product.id.toLowerCase())) return true
    const m = /^content_gap:[a-z]+:([a-z0-9-]+)$/.exec(r.key)
    return !!m && gs.has(m[1])
  })
}

function readinessItems(i: WorkspaceInput): WorkItem[] {
  return readinessForProduct(i.geoReadiness!, i.product, i.guides).map((r) => {
    const deferred = r.status === "deferred"
    const done = r.status === "completed"
    const unknown = r.status === "unknown"
    const stage: Stage = deferred ? "deferred" : done ? "closed" : r.owner ? "assigned" : "finding"
    return {
      key: `readiness:${r.key}`,
      source: "readiness" as const,
      issue: `${r.area}: ${r.title}`,
      evidence: [r.statusDetail ?? "No detail recorded."],
      evidenceState: unknown ? ("missing" as const) : r.overdue ? ("delayed" as const) : ("current" as const),
      owner: r.owner?.name ?? null,
      stage,
      status: deferred ? `Deferred${r.statusDetail ? ` — ${r.statusDetail}` : ""}` : unknown ? "Evidence missing" : r.overdue ? `${STAGE_LABEL[stage]} — overdue (due ${r.dueOn})` : STAGE_LABEL[stage],
      nextAction: r.nextAction ?? (deferred ? "Revisit when the hold is reviewed." : "Set a next action in the readiness list."),
      outcome: null,
      link: `${i.geoBase}/readiness#${r.id}`,
      history: [],
      heldBy: null,
    }
  })
}

/** Which directions of an approved link render now, by the storefront's rules (renderLinks). */
export function linkDirections(rendered: Map<string, string[]>, handle: string, guide: string): { forward: boolean; reverse: boolean } {
  const forward = (rendered.get(`/shop/${handle}`) ?? []).some((l) => (l.split(" → ")[1] ?? "").split(" (")[0] === guide)
  const reverse = (rendered.get(`/ingredients/${guide}`) ?? []).some((l) => l.startsWith(`${handle} as `))
  return { forward, reverse }
}

function linkItems(i: WorkspaceInput, hold: string | null): WorkItem[] {
  /* The latest approved change per guide carries the link's live state; earlier ones are history. */
  const latest = new Map<string, string>()
  for (const c of [...i.linkChanges!].filter((c) => c.state === "approved").sort((a, b) => (a.decidedAt ?? a.proposedAt).localeCompare(b.decidedAt ?? b.proposedAt)))
    latest.set(c.guide, c.id)
  return i.linkChanges!.map((c) => {
    const history: Approval[] = [{ what: `Proposed (${c.action} → ${c.guide})`, by: who(i.people, c.proposedBy)!, at: c.proposedAt }]
    if (c.decidedAt && c.decidedBy) history.push({ what: `${c.state === "approved" ? "Approved" : c.state === "rejected" ? "Rejected" : "Withdrawn"}${c.selfApproved ? " (own proposal)" : ""}`, by: who(i.people, c.decidedBy)!, at: c.decidedAt })
    const draft = c.state === "draft"
    const base = {
      key: `links:${c.id}`,
      source: "links" as const,
      issue: `Ingredient link: ${c.action} ${c.guide}`,
      /* Open: the proposer is on it. Decided: whoever made the decision answers for it. */
      owner: who(i.people, draft ? c.proposedBy : c.decidedBy ?? c.proposedBy),
      outcome: null,
      link: `/pranajiva/ingredient-links`,
      history,
    }
    const note = c.decisionNote ?? "Preview kept with the change."
    if (draft) {
      const deferred = !!hold
      return { ...base, evidence: [note], evidenceState: "current" as const, stage: (deferred ? "deferred" : "awaiting_approval") as Stage, status: deferred ? "Deferred — product held" : STAGE_LABEL.awaiting_approval, nextAction: deferred ? "Decide after the hold review." : "Review the preview and approve or reject.", heldBy: deferred ? hold : null }
    }
    if (c.state !== "approved") return { ...base, evidence: [note], evidenceState: "current" as const, stage: "closed" as Stage, status: c.state === "rejected" ? "Rejected" : "Withdrawn", nextAction: "None.", heldBy: null }
    if (latest.get(c.guide) !== c.id) return { ...base, evidence: [note], evidenceState: "current" as const, stage: "closed" as Stage, status: "Approved — superseded by a later change", nextAction: "None.", heldBy: null }
    if (!i.rendered)
      return { ...base, evidence: [note, "The ingredient registry could not be read, so which direction is live is unknown."], evidenceState: "missing" as const, stage: "published" as Stage, status: "Approved — live state unknown", nextAction: "Reload later; check the storefront registry feed if it persists.", heldBy: null }
    const { forward, reverse } = linkDirections(i.rendered, i.product.handle, c.guide)
    const removal = c.action === "remove"
    const evidence = [
      `Forward (product page → ${c.guide} guide): ${forward ? "live" : hold && !removal ? "deferred — product page held" : "not shown"}`,
      `Reverse (${c.guide} guide → product page): ${reverse ? "live" : "not shown"}`,
      note,
    ]
    if (removal) {
      const gone = !forward && !reverse
      return { ...base, evidence, evidenceState: "current" as const, stage: (gone ? "closed" : "finding") as Stage, status: gone ? "Approved — link removed" : "Approved removal — still shown", nextAction: gone ? "None." : "Check the storefront cache and the crawl.", heldBy: null }
    }
    if (forward && reverse) return { ...base, evidence, evidenceState: "current" as const, stage: "published" as Stage, status: "Approved — live both ways", nextAction: "None.", heldBy: null }
    if (!forward && hold)
      return {
        ...base,
        evidence,
        evidenceState: "current" as const,
        stage: "deferred" as Stage,
        status: `Approved — forward link deferred (product held)${reverse ? "; reverse link live" : "; reverse link not shown"}`,
        nextAction: reverse ? "Nothing until the hold review; the forward link appears when the product page is released." : "The reverse link should already show: check the guide is published and the ingredient line matches.",
        heldBy: hold,
      }
    return {
      ...base,
      evidence,
      evidenceState: "current" as const,
      stage: "finding" as Stage,
      status: !forward && !reverse ? "Approved — not shown in either direction" : !forward ? "Approved — forward link not shown" : "Approved — reverse link not shown",
      nextAction: "Check the guide is published and the ingredient line name matches the link's listed name.",
      heldBy: null,
    }
  })
}

export function improvementsForProduct(rows: ImprovementRow[], productUrl: string): ImprovementRow[] {
  const p = norm(productUrl)
  return rows.filter((r) => r.targets.some((t) => norm(t) === p))
}

function improvementItem(i: WorkspaceInput, r: ImprovementRow, hold: string | null, today: string): WorkItem {
  const history: Approval[] = []
  for (const e of r.events) {
    if (e.kind === "created") history.push({ what: "Proposed", by: who(i.people, e.actor)!, at: e.at })
    else if (e.kind === "status" && e.to) history.push({ what: `Status → ${e.to.replace("_", " ")}${e.note ? ` (${e.note})` : ""}`, by: who(i.people, e.actor)!, at: e.at })
    else if (e.kind === "rollback" || e.kind === "reopened") history.push({ what: e.kind === "rollback" ? "Rolled back" : "Reopened", by: who(i.people, e.actor)!, at: e.at })
  }
  const baselines = r.snapshots.filter((s) => s.milestone === "baseline").sort((a, b) => b.revision - a.revision)
  const baseline = baselines[0] ?? null
  const evidence: string[] = []
  let evidenceState: EvidenceState = "current"
  if (baseline) {
    const before = !r.implementedAt || Date.parse(baseline.asOf) <= Date.parse(r.implementedAt)
    evidence.push(`Baseline frozen ${day(baseline.asOf)} (rev ${baseline.revision})${baseline.retrospective ? " — retrospective" : ""}${before ? "" : " — AFTER the change went live"}`)
    if (!before || baseline.retrospective) evidenceState = "stale"
  } else if (r.status !== "proposed") {
    evidence.push("No baseline frozen.")
    evidenceState = "missing"
  }
  if (r.expectedOutcome) evidence.push(`Expected: ${r.expectedOutcome}`)

  let outcome: string | null = null
  let nextAction = ""
  let stage: Stage
  let status: string
  if (r.status === "proposed" || r.status === "approved" || r.status === "in_progress") {
    const waiting = r.status === "proposed"
    stage = hold ? "deferred" : waiting ? "awaiting_approval" : "approved"
    status = hold ? "Deferred — product held" : waiting ? STAGE_LABEL.awaiting_approval : STAGE_LABEL.approved
    nextAction = hold ? "Publication waits for the hold review." : waiting ? "Approve or reject in the improvements register." : "Publish, then mark it implemented (the baseline must be frozen first)."
  } else if (r.rolledBackAt) {
    stage = "closed"
    status = `Rolled back ${day(r.rolledBackAt)}`
    nextAction = "None."
  } else {
    const changeDay = istDay(r.implementedAt!)
    const frozen = new Map<number, ImprovementSnapshot>()
    for (const s of r.snapshots) if (s.milestone.startsWith("day")) {
      const n = Number(s.milestone.slice(3))
      if (!frozen.has(n) || frozen.get(n)!.revision < s.revision) frozen.set(n, s)
    }
    const overdue: string[] = []
    let next: string | null = null
    for (const n of REVIEW_WINDOWS) {
      const due = addDays(changeDay, n + 1)
      if (frozen.has(n)) continue
      if (today >= due) overdue.push(`${n}-day comparison was due ${due} and is not frozen yet`)
      else if (!next) next = `${n}-day comparison due ${due}`
    }
    const latest = [...REVIEW_WINDOWS].reverse().find((n) => frozen.has(n))
    if (latest) outcome = `${latest}-day: ${outcomeWords(frozen.get(latest)!.body)}`
    for (const o of overdue) evidence.push(o)
    if (overdue.length) evidenceState = "delayed"
    evidence.unshift(`Live since ${changeDay}${r.verifiedAt ? `, verified ${day(r.verifiedAt)}` : ", not verified yet"}`)
    if (r.status === "closed") {
      stage = "closed"
      status = `Closed — ${r.closeDecision ?? "no decision recorded"}`
      nextAction = "None."
    } else if (frozen.has(28)) {
      stage = "reviewed"
      status = STAGE_LABEL.reviewed
      nextAction = "Record the decision (keep, extend, revisit or roll back) and close it."
    } else {
      stage = "published"
      status = overdue.length ? `${STAGE_LABEL.published} — review overdue` : STAGE_LABEL.published
      nextAction = overdue.length ? "Freeze the overdue comparison, or note what data is missing." : next ? `Wait: ${next}.` : "Wait for the next comparison."
    }
  }
  return {
    key: `improvement:${r.id}`,
    source: "improvement",
    issue: `IV-${r.number}: ${r.title}`,
    evidence,
    evidenceState,
    owner: who(i.people, r.ownerId),
    stage,
    status,
    nextAction,
    outcome,
    link: `${i.geoBase}/opportunities/improvements/${r.id}`,
    history,
    heldBy: stage === "deferred" ? hold : null,
  }
}

/* ── Assembly ─────────────────────────────────────────────────────────────────────────────────── */

export function buildWorkspace(i: WorkspaceInput, now: Date = new Date()): Workspace {
  const hold = i.product.hold?.trim() || null
  const today = istDay(now.toISOString())
  const unavailable: string[] = []
  const items: WorkItem[] = []
  const gap = (name: string, link: string) => {
    unavailable.push(name)
    items.push({
      key: `unavailable:${name}`,
      source: name === "Catalogue checks" ? "catalogue" : name === "Search & AI visibility" ? "visibility" : name === "Readiness list" ? "readiness" : name === "Ingredient links" ? "links" : "improvement",
      issue: `${name} could not be read`,
      evidence: ["The source did not answer; its items are not shown, and nothing here means \"nothing to do\"."],
      evidenceState: "missing",
      owner: null,
      stage: "finding",
      status: "Evidence missing",
      nextAction: "Reload later; if it persists, check the source screen.",
      outcome: null,
      link,
      history: [],
      heldBy: null,
    })
  }
  if (i.catalogue) items.push(...catalogueItems(i, hold))
  else gap("Catalogue checks", `/pranajiva/catalogue/${i.product.id}`)
  if (i.visibility) items.push(...visibilityItems(i, hold))
  else gap("Search & AI visibility", `/pranajiva/catalogue/${i.product.id}#visibility`)
  if (i.geoReadiness) items.push(...readinessItems(i))
  else gap("Readiness list", `${i.geoBase}/readiness`)
  if (i.linkChanges) items.push(...linkItems(i, hold))
  else gap("Ingredient links", "/pranajiva/ingredient-links")
  if (i.improvements) {
    for (const r of improvementsForProduct(i.improvements, `${i.siteUrl}/shop/${i.product.handle}`)) items.push(improvementItem(i, r, hold, today))
  } else gap("Improvements register", `${i.geoBase}/opportunities/improvements`)

  items.sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) || Number(b.evidenceState !== "current") - Number(a.evidenceState !== "current") || a.key.localeCompare(b.key))
  const counts = Object.fromEntries(STAGE_ORDER.map((s) => [s, 0])) as Record<Stage, number>
  for (const it of items) counts[it.stage]++
  return { items, counts, unavailable, evidenceGaps: items.filter((x) => x.evidenceState !== "current").length, held: !!hold }
}
