/**
 * Product readiness — advisory, never a gate (Sprint 8 Phase A, S8-03/S8-04).
 *
 * Three kinds of finding, kept apart on purpose:
 *
 *   Google Shopping blocker   the storefront's own Merchant feed report (/feeds/google-shopping-report.json)
 *                             holds this offer out of Google Shopping. The rules live there, in
 *                             lib/merchant-feed.ts and the report route; nothing here re-implements them.
 *                             A blocker says nothing about whether the product can be published or sold —
 *                             publishing rules are unchanged.
 *   Improvement               optional: a fact the catalogue record lacks that the storefront, the feed or
 *                             the print kit would use (packed weight, directions, search text, ingredients).
 *   Unknown or stale          evidence that could not be read, is out of date, or does not apply yet (a
 *                             draft is not in the feed). These never count as a pass.
 *
 * Pure: everything it needs is passed in, so the rules are tested without a database or network.
 */

export type FeedLevel = "error" | "warning"

export interface FeedIssue {
  level: FeedLevel
  /** The product handle; the report's page checks may append "?variant=SKU". */
  product: string
  sku: string | null
  issue: string
}

export interface FeedReport {
  generatedAt: string
  issues: FeedIssue[]
  /** Item ids are SKUs: one item per size that made it into the feed. */
  items: { id: string }[]
}

/** What OPS knows about the report when it builds the panel. */
export type FeedEvidence =
  | { state: "fresh"; report: FeedReport }
  | { state: "stale"; report: FeedReport; reason: string }
  | { state: "unavailable"; reason: string }

export interface ReadinessVariant {
  id: string
  title: string | null
  sku: string | null
  pricePaise: number | null
  /** Packed (shipping) weight in grams, from Medusa's variant.weight. */
  weightGrams: number | null
}

export interface ReadinessProduct {
  id: string
  handle: string
  status: string
  description: string | null
  metadata: Record<string, unknown>
  variants: ReadinessVariant[]
}

export interface EditLocation {
  label: string
  /** An anchor on the product editor, or null when the fix is outside OPS. */
  anchor: string | null
}

export interface Finding {
  key: string
  kind: "blocker" | "improvement" | "unknown"
  reason: string
  /** "250 g Refill · PJ-BFP-250-REFILL", or null when the finding is about the whole product. */
  variant: string | null
  where: EditLocation
  source: string
}

export interface Readiness {
  blockers: Finding[]
  improvements: Finding[]
  unknown: Finding[]
  /** One line on the Google Shopping evidence: what was checked and when. Never phrased as a pass unless it is one. */
  feedLine: string
  /** True only when a fresh report was read and none of this product's offers is held out. */
  feedClear: boolean
}

/** Older than this, a report OPS holds is stale. The report is built on request, so this only bites on a fallback copy. */
export const FEED_STALE_AFTER_MINUTES = 60

const FEED_SOURCE = "Merchant feed report"
const RECORD_SOURCE = "Catalogue record"

const handleOf = (product: string) => product.split("?")[0].replace(/\/+$/, "")

/** Where the reason given by the feed report gets fixed. */
export function feedEditLocation(issue: string): EditLocation {
  if (/^No SKU|^Duplicate SKU/i.test(issue)) return { label: "SKU — Medusa's admin (sizes added here set it)", anchor: "sizes" }
  if (/^No INR price/i.test(issue)) return { label: "Price", anchor: "price" }
  if (/photo|^Image does not load/i.test(issue)) return { label: "Photographs", anchor: "photos" }
  if (/^No description/i.test(issue)) return { label: "The basics › Description", anchor: "basics" }
  if (/^Not published/i.test(issue)) return { label: "The basics › Status", anchor: "basics" }
  if (/^Health wording/i.test(issue)) return { label: "The basics › Title and description", anchor: "basics" }
  if (/packed weight/i.test(issue)) return { label: "Sizes › Packed weight", anchor: "sizes" }
  return { label: "Storefront — not editable in OPS; report it to engineering", anchor: null }
}

export function variantLabel(v: Pick<ReadinessVariant, "title" | "sku">): string {
  return [v.title || "Default", v.sku].filter(Boolean).join(" · ")
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "")
const hasList = (v: unknown) => Array.isArray(v) && v.length > 0

export function minutesBetween(fromIso: string, now: Date): number {
  const t = Date.parse(fromIso)
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : Math.floor((now.getTime() - t) / 60000)
}

export function formatIst(iso: string): string {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return iso
  return t.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) + " IST"
}

/**
 * Findings from the feed report for one product.
 *
 * A blocker is an offer the report holds OUT of the feed. The report also compares each included offer
 * with its product page; an error there on an offer that IS in the feed did not keep it out, so it is
 * "unknown" (the page check could not confirm it), never a blocker. Not hypothetical: on 10 Dec 2026 the
 * report flagged every two-size page "no Product schema" because it reads only a top-level Product, while
 * the pages carry a valid ProductGroup with one Product per SKU.
 */
function feedFindings(p: ReadinessProduct, report: FeedReport, kind: "blocker" | "unknown", staleNote: string): Finding[] {
  const bySku = new Map(p.variants.filter((v) => v.sku).map((v) => [v.sku as string, v]))
  const inFeed = new Set(report.items.map((i) => i.id))
  const seen = new Set<string>()
  const out: Finding[] = []
  for (const i of report.issues) {
    if (handleOf(i.product) !== p.handle) continue
    /* Warnings are advisory; packed weight is reported from the record instead (it is current). */
    if (i.level !== "error") continue
    const v = i.sku ? bySku.get(i.sku) : undefined
    const included = Boolean(i.sku && inFeed.has(i.sku))
    const key = `${included ? "page" : "feed"}:${i.sku ?? "-"}:${i.issue}`
    if (seen.has(key)) continue
    seen.add(key)
    const reason = included ? `In the Google Shopping feed, but the report's page check could not confirm it: ${i.issue}` : i.issue
    out.push({
      key,
      kind: included ? "unknown" : kind,
      reason: staleNote ? `${reason} (${staleNote})` : reason,
      variant: v ? variantLabel(v) : i.sku,
      where: feedEditLocation(i.issue),
      source: FEED_SOURCE,
    })
  }
  return out
}

export function assessReadiness(p: ReadinessProduct, feed: FeedEvidence, now: Date = new Date()): Readiness {
  const blockers: Finding[] = []
  const improvements: Finding[] = []
  const unknown: Finding[] = []
  let feedLine: string
  let feedClear = false

  /* ── Google Shopping ─────────────────────────────────────────────────────────────────────── */
  const published = p.status === "published"
  if (!published) {
    unknown.push({
      key: "feed:not-published",
      kind: "unknown",
      reason: "Not checked for Google Shopping: only products on the site are in the feed. It is checked once published.",
      variant: null,
      where: { label: "The basics › Status", anchor: "basics" },
      source: FEED_SOURCE,
    })
    feedLine = "Google Shopping: not evaluated while the product is not on the site."
  } else if (feed.state === "unavailable") {
    unknown.push({
      key: "feed:unavailable",
      kind: "unknown",
      reason: `Google Shopping eligibility unknown: the feed report could not be read (${feed.reason}).`,
      variant: null,
      where: { label: "Try again later; the report is on the storefront", anchor: null },
      source: FEED_SOURCE,
    })
    feedLine = "Google Shopping: unknown — the feed report could not be read."
  } else {
    const age = minutesBetween(feed.report.generatedAt, now)
    const stale = feed.state === "stale" || age > FEED_STALE_AFTER_MINUTES
    if (stale) {
      const note = `as of ${formatIst(feed.report.generatedAt)}, not current`
      unknown.push({
        key: "feed:stale",
        kind: "unknown",
        reason: `Google Shopping eligibility not current: the latest feed report OPS holds is from ${formatIst(feed.report.generatedAt)}${
          feed.state === "stale" ? ` (${feed.reason})` : ""
        }.`,
        variant: null,
        where: { label: "Try again later; the report is on the storefront", anchor: null },
        source: FEED_SOURCE,
      })
      unknown.push(...feedFindings(p, feed.report, "unknown", note))
      feedLine = `Google Shopping: not current — last report ${formatIst(feed.report.generatedAt)}.`
    } else {
      for (const f of feedFindings(p, feed.report, "blocker", "")) (f.kind === "blocker" ? blockers : unknown).push(f)
      const inFeed = new Set(feed.report.items.map((i) => i.id))
      /* A published size that is neither in the feed nor named by an error is unaccounted for: unknown, not a pass. */
      for (const v of p.variants) {
        if (v.sku && inFeed.has(v.sku)) continue
        if (blockers.some((b) => b.key.startsWith(`feed:${v.sku ?? "-"}:`))) continue
        unknown.push({
          key: `feed:missing:${v.id}`,
          kind: "unknown",
          reason: "This size is not in the feed report and no reason is given.",
          variant: variantLabel(v),
          where: { label: "Report it to engineering", anchor: null },
          source: FEED_SOURCE,
        })
      }
      const unconfirmed = unknown.filter((u) => u.key.startsWith("page:")).length
      feedClear = blockers.length === 0 && !unknown.some((u) => u.key.startsWith("feed:") || u.key.startsWith("page:"))
      feedLine = feedClear
        ? `Google Shopping: every size is in the feed (report ${formatIst(feed.report.generatedAt)}).`
        : `Google Shopping: ${blockers.length} blocker${blockers.length === 1 ? "" : "s"}${
            unconfirmed ? `, ${unconfirmed} page check${unconfirmed === 1 ? "" : "s"} unconfirmed` : ""
          } (report ${formatIst(feed.report.generatedAt)}).`
    }
  }

  /* ── Improvements, from the record itself (always current) ───────────────────────────────── */
  const m = p.metadata ?? {}
  const isHamper = hasList(m.contents)

  for (const v of p.variants) {
    if (v.weightGrams == null || v.weightGrams <= 0) {
      improvements.push({
        key: `weight:${v.id}`,
        kind: "improvement",
        reason: "No packed weight. Google Shopping gets no shipping weight, and the parcel weight is unknown. Packed weight is the weight of the sealed parcel, not the net fill.",
        variant: variantLabel(v),
        where: { label: "Sizes › Packed weight", anchor: "sizes" },
        source: RECORD_SOURCE,
      })
    }
    if (v.pricePaise == null && !published) {
      improvements.push({
        key: `price:${v.id}`,
        kind: "improvement",
        reason: "No INR price yet. It cannot be added to a cart once published.",
        variant: variantLabel(v),
        where: { label: "Price", anchor: "price" },
        source: RECORD_SOURCE,
      })
    }
  }
  if (!published && !text(p.description)) {
    improvements.push({ key: "description", kind: "improvement", reason: "No description yet. Google Shopping needs one once published.", variant: null, where: { label: "The basics › Description", anchor: "basics" }, source: RECORD_SOURCE })
  }
  if (!text(m.directions) && !isHamper) {
    improvements.push({ key: "directions", kind: "improvement", reason: "No “how to use” directions. The product page has no steps and the print kit prints no guide card.", variant: null, where: { label: "How to use it › Directions", anchor: "group-use" }, source: RECORD_SOURCE })
  }
  if (!text(m.seo_title)) {
    improvements.push({ key: "seo_title", kind: "improvement", reason: "No search title. The page falls back to the product name.", variant: null, where: { label: "Search & sharing › SEO title", anchor: "group-search" }, source: RECORD_SOURCE })
  }
  if (!text(m.seo_description)) {
    improvements.push({ key: "seo_description", kind: "improvement", reason: "No search description. Google writes its own snippet.", variant: null, where: { label: "Search & sharing › SEO description", anchor: "group-search" }, source: RECORD_SOURCE })
  }
  if (!isHamper && !hasList(m.ingredients)) {
    improvements.push({ key: "ingredients", kind: "improvement", reason: "No ingredients listed. The page shows no “What is in it” and no ingredient guide can link to it.", variant: null, where: { label: "What is in it › Ingredients", anchor: "group-composition" }, source: RECORD_SOURCE })
  }
  if (m.brand !== "pranajiva") {
    improvements.push({ key: "brand", kind: "improvement", reason: "Brand is not set on the product. It reaches the site only through its collection.", variant: null, where: { label: "Where it appears › Brand", anchor: "group-placement" }, source: RECORD_SOURCE })
  }

  return { blockers, improvements, unknown, feedLine, feedClear }
}

/** Counts for the catalogue list. */
export function readinessCounts(r: Readiness): { blockers: number; improvements: number; unknown: number } {
  return { blockers: r.blockers.length, improvements: r.improvements.length, unknown: r.unknown.length }
}

/* ── Priority ───────────────────────────────────────────────────────────────────────────────── */

export const PRIORITIES = ["P1", "P2", "P3"] as const
export type Priority = (typeof PRIORITIES)[number]
/** No row in pranajiva.product_controls means P3 — the owner's default for new products. */
export const DEFAULT_PRIORITY: Priority = "P3"

export function parsePriority(raw: unknown): Priority | null {
  const v = String(raw ?? "").trim().toUpperCase()
  return (PRIORITIES as readonly string[]).includes(v) ? (v as Priority) : null
}

/** Parses the report body defensively: a report OPS cannot read is "unavailable", never an empty pass. */
export function parseFeedReport(body: unknown): FeedReport | null {
  if (!body || typeof body !== "object") return null
  const b = body as Record<string, unknown>
  if (typeof b.generatedAt !== "string" || !Array.isArray(b.issues) || !Array.isArray(b.items)) return null
  const issues: FeedIssue[] = []
  for (const raw of b.issues) {
    if (!raw || typeof raw !== "object") return null
    const i = raw as Record<string, unknown>
    if ((i.level !== "error" && i.level !== "warning") || typeof i.product !== "string" || typeof i.issue !== "string") return null
    issues.push({ level: i.level, product: i.product, sku: typeof i.sku === "string" ? i.sku : null, issue: i.issue })
  }
  const items = b.items
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
    .map((x) => ({ id: String(x.id ?? "") }))
    .filter((x) => x.id)
  return { generatedAt: b.generatedAt, issues, items }
}
