/**
 * Product ↔ ingredient-guide links: the rules, with no database (Sprint 8 Phase B).
 *
 * The approved links live in pranajiva.ingredient_links (backend migration IngredientLinks1732800000000);
 * every change goes draft → preview → approval in OPS (lib/pranajiva/ingredient-links-data.ts). The
 * storefront renders from the same rows. This file says what a set of links *renders*, so a change
 * can be previewed as the exact list of public pages it alters before anyone approves it.
 *
 * ── The rendering rules (mirror of the storefront: lib/ingredient-map.ts, ProductDetails,
 *    app/ingredients/[slug]/page.tsx) ─────────────────────────────────────────────────────────
 *   Product page /shop/<handle> (published product): each ingredient line with an active link whose
 *     listed name is that line (trimmed) links to the guide — if the guide is published, and, on a
 *     held product page, only if it is one of the original seven. A variant exception adds
 *     "(sizes only)".
 *   Guide /ingredients/<slug> (published guide): every published product with an active link to it
 *     whose listed line still exists, each once, in catalogue order, with "as listed" and, for a
 *     variant exception, only those sizes.
 *   A link whose line no longer exists renders in neither direction: a gap, never a one-way link.
 *
 * ── Holds ─────────────────────────────────────────────────────────────────────────────────────
 * Held pages (storefront lib/page-holds.ts, read through its /feeds/ingredient-registry.json) must not
 * change at all. A change whose preview alters one cannot be approved. Links TO a held product from
 * an unheld guide are allowed, as before.
 */

export interface RegistryGuide {
  slug: string
  name: string
  published: boolean
  original: boolean
  match: { source: string; flags: string }
}

export interface Registry {
  guides: RegistryGuide[]
  holds: { productPages: string[]; guidePages: string[] }
}

export interface LinkProduct {
  id: string
  handle: string
  title: string
  status: string
  /** Ingredient line names in page order. */
  lines: string[]
  variants: Array<{ id: string; sku: string | null; title: string }>
}

export interface Link {
  productId: string
  guide: string
  listedName: string
  variantIds: string[] | null
  state: "active" | "removed"
}

export type ChangeAction = "add" | "update" | "remove"

export interface Proposal {
  action: ChangeAction
  productId: string
  guide: string
  listedName: string | null
  variantIds: string[] | null
}

export interface PageDiff {
  path: string
  before: string[]
  after: string[]
  held: boolean
}

export interface Preview {
  pages: PageDiff[]
  held: string[]
  /** Facts the approver should see that do not block approval. */
  notes: string[]
}

const norm = (s: string) => s.trim()

function sizesNote(link: Link, product: LinkProduct): { label: string; count: number } | null {
  if (!link.variantIds) return { label: "", count: product.variants.length }
  const ids = new Set(link.variantIds)
  const sizes = product.variants.filter((v) => ids.has(v.id))
  return sizes.length ? { label: ` (${sizes.map((v) => v.title).join(", ")} only)`, count: sizes.length } : null
}

/** Every public page these links put a link on, and what each says. Pages with no links are absent. */
export function renderLinks(links: Link[], products: LinkProduct[], registry: Registry): Map<string, string[]> {
  const guides = new Map(registry.guides.map((g) => [g.slug, g]))
  const heldProduct = new Set(registry.holds.productPages)
  const active = links.filter((l) => l.state === "active")
  const out = new Map<string, string[]>()

  for (const p of products) {
    if (p.status !== "published") continue
    const mine = active.filter((l) => l.productId === p.id)
    const lines: string[] = []
    for (const line of p.lines) {
      const link = mine.find((l) => norm(l.listedName) === norm(line))
      const g = link && guides.get(link.guide)
      if (!link || !g || !g.published || (heldProduct.has(p.handle) && !g.original)) continue
      const sizes = sizesNote(link, p)
      if (!sizes) continue
      lines.push(`${norm(line)} → ${g.slug}${sizes.label}`)
    }
    if (lines.length) out.set(`/shop/${p.handle}`, lines)
  }

  for (const g of registry.guides) {
    if (!g.published) continue
    const lines: string[] = []
    for (const p of products) {
      if (p.status !== "published") continue
      const link = active.find((l) => l.productId === p.id && l.guide === g.slug)
      if (!link || !p.lines.some((line) => norm(line) === norm(link.listedName))) continue
      const sizes = sizesNote(link, p)
      if (!sizes) continue
      lines.push(`${p.handle} as “${norm(link.listedName)}”${sizes.label}`)
    }
    if (lines.length) out.set(`/ingredients/${g.slug}`, lines)
  }
  return out
}

/** The pages whose rendered links differ, held ones marked. */
export function diffRenders(before: Map<string, string[]>, after: Map<string, string[]>, registry: Registry): PageDiff[] {
  const held = heldPaths(registry)
  const paths = [...new Set([...before.keys(), ...after.keys()])].sort()
  return paths
    .map((path) => ({ path, before: before.get(path) ?? [], after: after.get(path) ?? [], held: held.has(path) }))
    .filter((d) => JSON.stringify(d.before) !== JSON.stringify(d.after))
}

export function heldPaths(registry: Registry): Set<string> {
  return new Set([
    ...registry.holds.productPages.map((h) => `/shop/${h}`),
    ...registry.holds.guidePages.map((s) => `/ingredients/${s}`),
  ])
}

/** The links after a proposal is applied. */
export function applyProposal(links: Link[], p: Proposal): Link[] {
  const rest = links.filter((l) => !(l.productId === p.productId && l.guide === p.guide))
  const current = links.find((l) => l.productId === p.productId && l.guide === p.guide)
  if (p.action === "remove") return current ? [...rest, { ...current, state: "removed" }] : links
  return [...rest, { productId: p.productId, guide: p.guide, listedName: p.listedName ?? "", variantIds: p.variantIds, state: "active" }]
}

/**
 * Whether a proposal makes sense against the current links and catalogue. Returns the problem in
 * words, or null. These are hard stops; softer facts go in the preview's notes.
 */
export function checkProposal(p: Proposal, links: Link[], products: LinkProduct[], registry: Registry): string | null {
  const product = products.find((x) => x.id === p.productId)
  if (!product) return "That product is not in the PranaJiva catalogue."
  const guide = registry.guides.find((g) => g.slug === p.guide)
  if (!guide) return `There is no ingredient guide “${p.guide}”.`
  const current = links.find((l) => l.productId === p.productId && l.guide === p.guide)
  const isActive = current?.state === "active"

  if (p.action === "remove") return isActive ? null : "There is no approved link to remove."
  if (p.action === "add" && isActive) return "This product already links to that guide. Propose a change to it instead."
  if (p.action === "update" && !isActive) return "There is no approved link to change. Propose a new link instead."

  const name = norm(p.listedName ?? "")
  if (!name) return "Choose the ingredient line that carries the link."
  if (!product.lines.some((l) => norm(l) === name)) return `“${name}” is not one of this product's ingredient lines.`
  const taken = links.find((l) => l.state === "active" && l.productId === p.productId && l.guide !== p.guide && norm(l.listedName) === name)
  if (taken) return `“${name}” already links to ${taken.guide}. One line links to one guide.`
  if (p.variantIds) {
    if (!p.variantIds.length) return "Choose at least one size, or all sizes."
    const ids = new Set(product.variants.map((v) => v.id))
    if (p.variantIds.some((id) => !ids.has(id))) return "One of the chosen sizes is not this product's."
    if (p.variantIds.length === product.variants.length) return "Every size is chosen: leave it as all sizes instead."
  }
  if (p.action === "update" && current && norm(current.listedName) === name && sameIds(current.variantIds, p.variantIds)) {
    return "Nothing would change."
  }
  return null
}

const sameIds = (a: string[] | null, b: string[] | null) =>
  a === null || b === null ? a === b : a.length === b.length && [...a].sort().join() === [...b].sort().join()

/** What approving this proposal would change on the public site. */
export function previewProposal(p: Proposal, links: Link[], products: LinkProduct[], registry: Registry): Preview {
  const pages = diffRenders(renderLinks(links, products, registry), renderLinks(applyProposal(links, p), products, registry), registry)
  const notes: string[] = []
  const product = products.find((x) => x.id === p.productId)
  const guide = registry.guides.find((g) => g.slug === p.guide)
  if (product && product.status !== "published") notes.push(`${product.title} is not published: the link renders when it is.`)
  if (guide && !guide.published) notes.push(`The ${guide.name} guide is not published: the link renders when it is.`)
  if (product && guide && guide.published && !guide.original && registry.holds.productPages.includes(product.handle)) {
    notes.push(`${product.title}'s page is held: it links only the original guides, so this link shows on the guide only.`)
  }
  if (guide && p.action !== "remove" && p.listedName && !new RegExp(guide.match.source, guide.match.flags).test(p.listedName)) {
    notes.push(`“${p.listedName}” does not read like ${guide.name}. Check this is the right guide.`)
  }
  if (!pages.length) notes.push("No public page changes, so nothing is sent to search engines.")
  return { pages, held: pages.filter((d) => d.held).map((d) => d.path), notes }
}

/** Active links whose ingredient line no longer exists on the product: they render nowhere. */
export function linkGaps(links: Link[], products: LinkProduct[]): Array<{ link: Link; product: LinkProduct | null }> {
  return links
    .filter((l) => l.state === "active")
    .map((l) => ({ link: l, product: products.find((p) => p.id === l.productId) ?? null }))
    .filter(({ link, product }) => !product || !product.lines.some((line) => norm(line) === norm(link.listedName)))
}

/** Ingredient line names from product metadata, in either stored shape. */
export function linesOf(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((i) => (typeof i === "string" ? i : i && typeof i === "object" ? String((i as { name?: unknown }).name ?? "") : ""))
    .map((s) => s.trim())
    .filter(Boolean)
}

/** The registry the storefront serves, or null if it is not the expected shape. */
export function parseRegistry(raw: unknown): Registry | null {
  const r = raw as Partial<Registry> | null
  if (!r || !Array.isArray(r.guides) || !r.holds || !Array.isArray(r.holds.productPages) || !Array.isArray(r.holds.guidePages)) return null
  const guides = r.guides.filter(
    (g): g is RegistryGuide =>
      Boolean(g) && typeof g.slug === "string" && typeof g.name === "string" && typeof g.published === "boolean" &&
      typeof g.original === "boolean" && typeof g.match?.source === "string"
  )
  if (guides.length !== r.guides.length || !guides.length) return null
  return {
    guides,
    holds: { productPages: r.holds.productPages.map(String), guidePages: r.holds.guidePages.map(String) },
  }
}

/** The state a draft was based on, to tell whether it must be previewed again before approval. */
export function baseOf(links: Link[], productId: string, guide: string): string {
  const l = links.find((x) => x.productId === productId && x.guide === guide)
  return JSON.stringify(l ? { listedName: l.listedName, variantIds: l.variantIds, state: l.state } : null)
}
