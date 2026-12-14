/**
 * PranaJiva taxonomy — the rules, with no database. Reads and writes: taxonomy-data.ts.
 *
 * Three things are managed in OPS (/pranajiva/taxonomy):
 *   pillar     the big shelf (Personal Care)
 *   sub-group  a need within a pillar (Massage Oils); one sub-group can sit under several pillars
 *   placement  a product shown in one ticked pillar × sub-group pair — exactly one home per product,
 *              any number of "also in"
 *
 * Every rule the screens promise is decided here, so the product page panel and the Taxonomy page
 * cannot disagree, and the tests in __tests__/taxonomy.test.mts pin them. Nothing in this file is a
 * list of pillars or sub-groups: those are rows, added in OPS without a deploy.
 */

export interface Pillar {
  id: string
  slug: string
  name: string
  tagline: string | null
  description: string | null
  icon: string | null
  bannerUrl: string | null
  seoTitle: string | null
  seoDescription: string | null
  displayOrder: number
  isActive: boolean
  showOnHomepage: boolean
  showInNav: boolean
}

export interface Subgroup {
  id: string
  slug: string
  name: string
  description: string | null
  icon: string | null
  thumbnailUrl: string | null
  seoTitle: string | null
  seoDescription: string | null
  displayOrder: number
  isActive: boolean
  showInNav: boolean
}

export interface Pair {
  pillarId: string
  subgroupId: string
  displayOrder: number
}

export interface Placement {
  productId: string
  pillarId: string
  subgroupId: string
  isHome: boolean
}

export interface TaxProduct {
  id: string
  title: string
  handle: string
  /** Medusa status: published | draft | proposed | rejected. Only published is live. */
  status: string
  collectionHandle: string | null
  collectionTitle: string | null
}

export interface Taxonomy {
  pillars: Pillar[]
  subgroups: Subgroup[]
  pairs: Pair[]
  placements: Placement[]
  products: TaxProduct[]
}

/** A user-facing refusal. Its message is shown on the screen as written. */
export class TaxonomyError extends Error {}

/** The collection that keeps gift hampers outside the pillars. */
export const HAMPER_COLLECTION = "gift-hampers"

export const isLive = (p: Pick<TaxProduct, "status">) => p.status === "published"
export const isHamper = (p: Pick<TaxProduct, "collectionHandle">) =>
  (p.collectionHandle ?? "").toLowerCase() === HAMPER_COLLECTION

export const pairKey = (pillarId: string, subgroupId: string) => `${pillarId}|${subgroupId}`

export function splitPairKey(key: string): { pillarId: string; subgroupId: string } | null {
  const [pillarId, subgroupId, extra] = key.split("|")
  if (!pillarId || !subgroupId || extra !== undefined) return null
  return { pillarId, subgroupId }
}

/** Web-safe slug: lowercase letters, digits and single hyphens. Same shape the database checks. */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "")
}

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/

export function checkSlug(slug: string, taken: Iterable<string>, label: string): string {
  const s = slugify(slug)
  if (!s || !SLUG_RE.test(s)) throw new TaxonomyError(`${label} needs a web address made of letters and numbers.`)
  for (const t of taken) if (t === s) throw new TaxonomyError(`The web address “${s}” is already used by another ${label.toLowerCase()}.`)
  return s
}

export function byOrder<T extends { displayOrder: number; name: string }>(a: T, b: T): number {
  return a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)
}

/** "Personal Care › Massage Oils" for a pair, or null when either side is unknown. */
export function pairLabel(t: Pick<Taxonomy, "pillars" | "subgroups">, pillarId: string, subgroupId: string): string | null {
  const p = t.pillars.find((x) => x.id === pillarId)
  const s = t.subgroups.find((x) => x.id === subgroupId)
  return p && s ? `${p.name} › ${s.name}` : null
}

/**
 * Every ticked pair as a choice for a form, pillars then sub-groups in their order. Retired ones are
 * included (marked) so an existing placement in one still shows as selected.
 */
export function pairOptions(t: Pick<Taxonomy, "pillars" | "subgroups" | "pairs">) {
  const pillars = [...t.pillars].sort(byOrder)
  const subgroups = new Map(t.subgroups.map((s) => [s.id, s]))
  return pillars.flatMap((p) =>
    t.pairs
      .filter((pr) => pr.pillarId === p.id && subgroups.has(pr.subgroupId))
      .map((pr) => ({ pr, s: subgroups.get(pr.subgroupId)! }))
      .sort((a, b) => a.pr.displayOrder - b.pr.displayOrder || byOrder(a.s, b.s))
      .map(({ s }) => ({
        key: pairKey(p.id, s.id),
        pillarName: p.name,
        subgroupName: s.name,
        active: p.isActive && s.isActive,
      }))
  )
}

/** A product's current home key and also-in keys, as the forms take them. */
export function placementsOf(t: Pick<Taxonomy, "placements">, productId: string) {
  const mine = t.placements.filter((p) => p.productId === productId)
  const home = mine.find((p) => p.isHome)
  return {
    home: home ? pairKey(home.pillarId, home.subgroupId) : "",
    alsoIn: mine.filter((p) => !p.isHome).map((p) => pairKey(p.pillarId, p.subgroupId)),
  }
}

/* ── Placements ──────────────────────────────────────────────────────────────────────────────── */

export interface PlacementInput {
  /** pairKey of the home, or "" for none. */
  home: string
  /** pairKeys of the "also in" placements. */
  alsoIn: string[]
}

/**
 * Turn what a form sent into the placements to store, or refuse with a message.
 *
 * - home and every also-in must be a ticked pair;
 * - a live product must keep a home (it can be moved, not removed);
 * - a gift hamper is never placed — hampers stay in their own collection;
 * - an also-in equal to the home is dropped, and duplicates collapse.
 *
 * Retired pillars and sub-groups are allowed (an existing placement survives a retire), but the
 * product page and the audit say so.
 */
export function planPlacements(t: Pick<Taxonomy, "pairs">, product: TaxProduct, input: PlacementInput): Placement[] {
  if (isHamper(product)) {
    throw new TaxonomyError("Gift hampers stay in their own collection and are not placed in pillars.")
  }
  const ticked = new Set(t.pairs.map((p) => pairKey(p.pillarId, p.subgroupId)))
  const home = input.home.trim()

  if (!home) {
    if (isLive(product)) {
      throw new TaxonomyError("A live product must keep a home. Choose another home instead of removing it.")
    }
    if (input.alsoIn.some((k) => k.trim())) {
      throw new TaxonomyError("Choose a home before adding “also in” places.")
    }
    return []
  }

  const out: Placement[] = []
  const seen = new Set<string>()
  const add = (key: string, isHome: boolean) => {
    const pair = splitPairKey(key)
    if (!pair || !ticked.has(key)) {
      throw new TaxonomyError("That pillar and sub-group are not paired. Tick them in the matrix first.")
    }
    if (seen.has(key)) return
    seen.add(key)
    out.push({ productId: product.id, ...pair, isHome })
  }

  add(home, true)
  for (const k of input.alsoIn) if (k.trim()) add(k.trim(), false)
  return out
}

/* ── Retiring, unpairing ─────────────────────────────────────────────────────────────────────── */

/**
 * Live products whose home depends on a pillar or sub-group. Retiring it would leave them with no
 * shelf on the website, so the retire is refused until they are moved.
 */
export function retireBlockers(t: Taxonomy, kind: "pillar" | "subgroup", id: string): TaxProduct[] {
  const homes = t.placements.filter((p) => p.isHome && (kind === "pillar" ? p.pillarId === id : p.subgroupId === id))
  const ids = new Set(homes.map((p) => p.productId))
  return t.products.filter((p) => ids.has(p.id) && isLive(p))
}

/**
 * Live products whose page on pranajiva.in sits under this pillar or sub-group (home or also-in).
 * While there are any, the web address (slug) cannot change: the old address is linked and indexed,
 * and the site has no way to know where it went.
 */
export function addressBlockers(t: Taxonomy, kind: "pillar" | "subgroup", id: string): TaxProduct[] {
  const ids = new Set(
    t.placements.filter((p) => (kind === "pillar" ? p.pillarId : p.subgroupId) === id).map((p) => p.productId)
  )
  return t.products.filter((p) => ids.has(p.id) && isLive(p))
}

/** Every product placed in a pair (live or draft, home or also-in). A pair in use cannot be removed. */
export function unpairBlockers(t: Taxonomy, pillarId: string, subgroupId: string): TaxProduct[] {
  const ids = new Set(
    t.placements.filter((p) => p.pillarId === pillarId && p.subgroupId === subgroupId).map((p) => p.productId)
  )
  return t.products.filter((p) => ids.has(p.id))
}

export function namesOf(products: TaxProduct[], max = 4): string {
  const names = products.map((p) => p.title)
  return names.length <= max ? names.join(", ") : `${names.slice(0, max).join(", ")} and ${names.length - max} more`
}

/* ── Preview ─────────────────────────────────────────────────────────────────────────────────── */

export interface PreviewSection {
  subgroup: Subgroup
  products: { product: TaxProduct; isHome: boolean }[]
}

export interface PreviewPillar {
  pillar: Pillar
  sections: PreviewSection[]
  liveCount: number
}

/**
 * How the website will be organised once it reads the taxonomy: active pillars in order, each with
 * its active, paired sub-groups in order, and the products placed there. Drafts are included (marked
 * by status) so the owner sees where a product lands before publishing it; liveCount counts only
 * published products, once each per pillar.
 */
export function buildPreview(t: Taxonomy): PreviewPillar[] {
  const products = new Map(t.products.map((p) => [p.id, p]))
  return t.pillars
    .filter((p) => p.isActive)
    .sort(byOrder)
    .map((pillar) => {
      const sections = t.pairs
        .filter((pr) => pr.pillarId === pillar.id)
        .map((pr) => ({ pr, subgroup: t.subgroups.find((s) => s.id === pr.subgroupId) }))
        .filter((x): x is { pr: Pair; subgroup: Subgroup } => Boolean(x.subgroup?.isActive))
        .sort((a, b) => a.pr.displayOrder - b.pr.displayOrder || byOrder(a.subgroup, b.subgroup))
        .map(({ subgroup }) => ({
          subgroup,
          products: t.placements
            .filter((pl) => pl.pillarId === pillar.id && pl.subgroupId === subgroup.id)
            .map((pl) => ({ product: products.get(pl.productId), isHome: pl.isHome }))
            .filter((x): x is { product: TaxProduct; isHome: boolean } => Boolean(x.product))
            .sort((a, b) => Number(b.isHome) - Number(a.isHome) || a.product.title.localeCompare(b.product.title)),
        }))
      const live = new Set(sections.flatMap((s) => s.products.filter((x) => isLive(x.product)).map((x) => x.product.id)))
      return { pillar, sections, liveCount: live.size }
    })
}

/* ── Audit ───────────────────────────────────────────────────────────────────────────────────── */

export type FindingLevel = "fix" | "check"

export interface Finding {
  level: FindingLevel
  text: string
  productId?: string
}

/**
 * Problems to fix, most serious first. "fix" means the website would be wrong after the switch-over;
 * "check" means it works but probably isn't what was meant.
 */
export function auditTaxonomy(t: Taxonomy): Finding[] {
  const out: Finding[] = []
  const pillar = new Map(t.pillars.map((p) => [p.id, p]))
  const subgroup = new Map(t.subgroups.map((s) => [s.id, s]))
  const homeOf = new Map(t.placements.filter((p) => p.isHome).map((p) => [p.productId, p]))

  for (const product of t.products) {
    if (isHamper(product)) continue
    const home = homeOf.get(product.id)
    if (!home) {
      if (isLive(product)) out.push({ level: "fix", text: `${product.title} is live but has no home.`, productId: product.id })
      else out.push({ level: "check", text: `${product.title} (draft) has no home yet.`, productId: product.id })
      continue
    }
    const p = pillar.get(home.pillarId)
    const s = subgroup.get(home.subgroupId)
    if (isLive(product) && (!p?.isActive || !s?.isActive)) {
      out.push({
        level: "fix",
        text: `${product.title} is live but its home (${p?.name ?? "?"} › ${s?.name ?? "?"}) is retired.`,
        productId: product.id,
      })
    }
  }

  for (const p of t.pillars.filter((x) => x.isActive)) {
    if (!t.pairs.some((pr) => pr.pillarId === p.id && subgroup.get(pr.subgroupId)?.isActive)) {
      out.push({ level: "check", text: `Pillar ${p.name} has no active sub-groups, so its page would be empty.` })
    }
  }
  for (const s of t.subgroups.filter((x) => x.isActive)) {
    if (!t.pairs.some((pr) => pr.subgroupId === s.id)) {
      out.push({ level: "check", text: `Sub-group ${s.name} is not under any pillar.` })
    }
  }

  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "fix" ? -1 : 1))
}
