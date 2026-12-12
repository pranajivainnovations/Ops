/**
 * Content gaps (Sprint 8 Phase C): what the approved ingredient links expect on the public pages,
 * compared with what is there. Rules only, no database — the data comes from content-gaps-data.ts and
 * the findings are recorded in GEO Readiness & Pending Actions (backend readiness_findings).
 *
 * Advisory: nothing here changes a link, a page or a product. Every finding suggests one next step —
 * link, improve or write — and a person decides.
 *
 * ── Findings (one readiness item each; keys are stable so history follows them) ─────────────────
 *   content_gap:guide:<ingredient>  Missing guide — a published product lists an ingredient with no
 *                                   published guide. One item per ingredient, every affected product
 *                                   listed together. Suggests improve (a draft guide or an article
 *                                   already covers it) or write (nothing does).
 *   content_gap:link:<guide>        Not linked — a line matches a published guide (by the guide's own
 *                                   match rule) but has no approved link. Suggests link.
 *   content_gap:pages:<guide>       Live links differ — the daily crawl does not show a link the approved
 *                                   mapping renders, or shows one it does not. Suggests link.
 *   content_gap:crawl               No crawl evidence at all: nothing could be compared.
 *
 * ── Status ────────────────────────────────────────────────────────────────────────────────────
 *   pending   a gap someone can act on now.
 *   deferred  every page or product it involves is held (storefront page-holds, via the registry):
 *             held pages do not change until their review.
 *   unknown   the evidence is unavailable: no crawl yet, a page the last crawl did not see, or a link
 *             approved after the last crawl.
 * "Expected" is exactly what the storefront renders from the approved links (renderLinks, the same
 * rules OPS previews approvals with), so a gap here is a real difference, not a second opinion.
 */

import type { Link, LinkProduct, Registry, RegistryGuide } from "./ingredient-links"

export type FindingStatus = "pending" | "deferred" | "unknown"
export type NextStep = "link" | "improve" | "write"

export interface Finding {
  key: string
  title: string
  status: FindingStatus
  priority: 0 | 1 | 2
  step: NextStep
  detail: string
  nextAction: string
  link: string
}

/** What the last daily SEO crawl saw. Paths only ("/shop/x"), no host. */
export interface CrawlEvidence {
  /** When the crawl finished (ISO). */
  at: string
  /** Every page path the crawl stored. */
  pages: Set<string>
  /** Product ↔ guide links the crawl saw, as "from|to". */
  links: Set<string>
}

/** A crawled page that could already cover an ingredient: a knowledge article or a guide. */
export interface ContentPage {
  path: string
  title: string
  h1: string
}

export interface GapInput {
  links: Array<Link & { renderedChangedAt?: string | null }>
  products: LinkProduct[]
  registry: Registry
  /** renderLinks(links, products, registry): what the storefront renders from the approved links. */
  rendered: Map<string, string[]>
  /** null: the crawl has stored no links yet. */
  crawl: CrawlEvidence | null
  /** Crawled articles and guides; null: the crawl has stored no pages, so existing content is not known. */
  content: ContentPage[] | null
}

const LINK = "/pranajiva/ingredient-links"
const norm = (s: string) => s.trim()
const pair = (from: string, to: string) => `${from}|${to}`

export function slugOf(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "")
}

/** "Turmeric Powder (Haldi)" → "Turmeric": the ingredient, without its form or a gloss. */
export function coreName(line: string): string {
  const s = line
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(powder|extract|oil|cold-pressed|organic|dried|whole|seeds?)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
  return s || line.trim()
}

function matcher(g: RegistryGuide): RegExp | null {
  try {
    return new RegExp(g.match.source, g.match.flags.replace(/[gy]/g, ""))
  } catch {
    return null
  }
}

const list = (xs: string[], max = 6) => (xs.length <= max ? xs.join(", ") : `${xs.slice(0, max).join(", ")} and ${xs.length - max} more`)
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

interface Affected {
  product: LinkProduct
  line: string
}

export function contentGaps({ links, products, registry, rendered, crawl, content }: GapInput): Finding[] {
  const guides = new Map(registry.guides.map((g) => [g.slug, g]))
  const heldProduct = new Set(registry.holds.productPages)
  const heldGuide = new Set(registry.holds.guidePages)
  const active = links.filter((l) => l.state === "active")
  const published = products.filter((p) => p.status === "published")
  const matchers = registry.guides.map((g) => ({ g, re: matcher(g) }))
  const out: Finding[] = []

  /* Existing content that could already cover an ingredient: an article or guide whose title or
     main heading names it. Related-article cards further down a page are not counted. */
  const coverage = (test: (s: string) => boolean, exceptGuide?: string) =>
    (content ?? [])
      .filter((c) => c.path !== `/ingredients/${exceptGuide}` && (test(c.title) || test(c.h1)))
      .slice(0, 3)
      .map((c) => `${c.path} (“${c.title || c.h1}”)`)

  /* ── 1. Missing guides and unlinked ingredients, from every line on a published product ── */
  const missing = new Map<string, { name: string; draft: RegistryGuide | null; affected: Affected[]; test: (s: string) => boolean }>()
  const unlinked = new Map<string, { g: RegistryGuide; affected: Affected[] }>()
  for (const p of published) {
    for (const line of p.lines) {
      const link = active.find((l) => l.productId === p.id && norm(l.listedName) === norm(line))
      if (link) {
        const g = guides.get(link.guide)
        if (g?.published) continue
        const re = g ? matcher(g) : null
        const m = missing.get(link.guide) ?? { name: g?.name ?? link.guide, draft: g ?? null, affected: [], test: re ? (s: string) => re.test(s) : wordTest(coreName(line)) }
        m.affected.push({ product: p, line })
        missing.set(link.guide, m)
        continue
      }
      const hits = matchers.filter((x) => x.re?.test(line)).map((x) => x.g)
      const pub = hits.find((g) => g.published)
      if (pub) {
        const u = unlinked.get(pub.slug) ?? { g: pub, affected: [] }
        u.affected.push({ product: p, line })
        unlinked.set(pub.slug, u)
        continue
      }
      const draft = hits[0] ?? null
      const name = draft?.name ?? coreName(line)
      const key = draft?.slug ?? slugOf(name)
      if (!key) continue
      const re = draft ? matcher(draft) : null
      const m = missing.get(key) ?? { name, draft, affected: [], test: re ? (s: string) => re.test(s) : wordTest(name) }
      m.affected.push({ product: p, line })
      missing.set(key, m)
    }
  }

  for (const [key, m] of missing) {
    const names = m.affected.map((a) => `${a.product.title} (“${norm(a.line)}”)`)
    const held = m.affected.filter((a) => heldProduct.has(a.product.handle)).map((a) => a.product.title)
    const allHeld = held.length === m.affected.length || heldGuide.has(key)
    const articles = coverage(m.test)
    const existing = [...(m.draft ? [`draft guide “${m.draft.name}” (not published)`] : []), ...articles]
    const step: NextStep = existing.length ? "improve" : "write"
    const existingText = existing.length
      ? existing.join("; ")
      : content === null
        ? "not known yet (the crawl has stored no pages; check for an article before writing)"
        : "none found"
    const nextAction =
      step === "improve"
        ? m.draft
          ? `Improve — finish and publish the draft ${m.name} guide; its approved links then appear.`
          : `Improve — build a ${m.name} guide from the existing content listed, then draft its links in OPS → Ingredient links.`
        : `Write — a ${m.name} guide, then draft its links in OPS → Ingredient links.`
    out.push({
      key: `content_gap:guide:${slugOf(key) || "unnamed"}`,
      title: `Missing guide: ${m.name}`,
      status: allHeld ? "deferred" : "pending",
      priority: 1,
      step,
      detail:
        `${plural(m.affected.length, "product")}: ${list(names)}. Existing content: ${existingText}.` +
        (held.length ? ` Held until its review: ${list(held)}.` : ""),
      nextAction: allHeld ? `${nextAction} The links stay off held pages until the hold is lifted.` : nextAction,
      link: LINK,
    })
  }

  for (const [slug, u] of unlinked) {
    const names = u.affected.map((a) => `${a.product.title} (“${norm(a.line)}”)`)
    const held = u.affected.filter((a) => heldProduct.has(a.product.handle)).map((a) => a.product.title)
    const allHeld = held.length === u.affected.length || heldGuide.has(slug)
    out.push({
      key: `content_gap:link:${slug}`,
      title: `Not linked: ${u.g.name} guide`,
      status: allHeld ? "deferred" : "pending",
      priority: 1,
      step: "link",
      detail:
        `The published guide /ingredients/${slug} matches ${plural(u.affected.length, "listed ingredient")} with no approved link: ${list(names)}.` +
        (held.length || heldGuide.has(slug) ? ` Held until its review: ${list([...held, ...(heldGuide.has(slug) ? [`the ${u.g.name} guide`] : [])])}.` : ""),
      nextAction: `Link — draft a link from each line to the ${u.g.name} guide in OPS → Ingredient links; it goes live once approved.`,
      link: LINK,
    })
  }

  /* ── 2. Expected links on the live pages vs what the crawl saw ── */
  if (!crawl) {
    out.push({
      key: "content_gap:crawl",
      title: "Live ingredient links could not be checked",
      status: "unknown",
      priority: 2,
      step: "link",
      detail: "The daily SEO crawl has not stored any page links yet, so the approved links could not be compared with the live pages.",
      nextAction: "Nothing to do yet: the next daily SEO crawl stores each page's links.",
      link: LINK,
    })
    return out
  }

  const expected = new Set<string>()
  for (const [path, lines] of rendered) {
    for (const l of lines) {
      if (path.startsWith("/shop/")) {
        const slug = l.slice(l.lastIndexOf(" → ") + 3).split(/[ (]/)[0]
        expected.add(pair(path, `/ingredients/${slug}`))
      } else {
        expected.add(pair(path, `/shop/${l.split(" as ")[0]}`))
      }
    }
  }
  const changedAt = new Map<string, string>()
  for (const l of links) {
    const p = products.find((x) => x.id === l.productId)
    if (!p || !l.renderedChangedAt) continue
    changedAt.set(pair(`/shop/${p.handle}`, `/ingredients/${l.guide}`), l.renderedChangedAt)
    changedAt.set(pair(`/ingredients/${l.guide}`, `/shop/${p.handle}`), l.renderedChangedAt)
  }
  const productTitle = (path: string) => products.find((p) => `/shop/${p.handle}` === path)?.title ?? path
  const guideOfPair = (from: string, to: string) => (from.startsWith("/ingredients/") ? from : to).slice("/ingredients/".length)
  const isHeld = (from: string) => (from.startsWith("/shop/") ? heldProduct.has(from.slice(6)) : heldGuide.has(from.slice(13)))
  const crawled = new Date(crawl.at).getTime()

  type Note = { kind: "missing" | "unexpected" | "unknown" | "held"; text: string }
  const byGuide = new Map<string, Note[]>()
  for (const p of new Set([...expected, ...crawl.links])) {
    const [from, to] = p.split("|")
    const want = expected.has(p)
    const seen = crawl.links.has(p)
    const what = from.startsWith("/shop/") ? `${productTitle(from)} → guide` : `guide → ${productTitle(to)}`
    let note: Note | null = null
    const changed = changedAt.get(p)
    if (!crawl.pages.has(from)) note = { kind: "unknown", text: `${what}: ${from} was not in the last crawl` }
    else if (changed && new Date(changed).getTime() > crawled) note = { kind: "unknown", text: `${what}: approved after the last crawl` }
    else if (want && !seen) note = { kind: "missing", text: `${what}: approved but not on ${from}` }
    else if (!want && seen) note = { kind: "unexpected", text: `${what}: on ${from} but not in the approved links` }
    if (!note) continue
    if (isHeld(from)) note = { kind: "held", text: `${note.text} (held page)` }
    const slug = guideOfPair(from, to)
    byGuide.set(slug, [...(byGuide.get(slug) ?? []), note])
  }

  for (const [slug, notes] of byGuide) {
    const name = guides.get(slug)?.name ?? slug
    const status: FindingStatus = notes.some((n) => n.kind === "missing" || n.kind === "unexpected")
      ? "pending"
      : notes.some((n) => n.kind === "unknown")
        ? "unknown"
        : "deferred"
    const when = new Date(crawl.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
    out.push({
      key: `content_gap:pages:${slugOf(slug)}`,
      title: `Live links differ: ${name} guide`,
      status,
      priority: 2,
      step: "link",
      detail: `Compared with the crawl of ${when}: ${list(notes.map((n) => n.text), 8)}.`,
      nextAction:
        status === "pending"
          ? "Link — if an approved link is still missing after the next crawl, tell the developer; a link shown but not approved needs a draft in OPS → Ingredient links (approve or remove)."
          : status === "unknown"
            ? "Nothing to do yet: the next daily SEO crawl checks these pages."
            : "Nothing to do until the hold is lifted; held pages do not change before their review.",
      link: LINK,
    })
  }

  return out.sort((a, b) => a.key.localeCompare(b.key))
}

function wordTest(name: string): (s: string) => boolean {
  const words = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")
  if (!words) return () => false
  const re = new RegExp(`(^|[^a-z0-9])${words}($|[^a-z0-9])`, "i")
  return (s: string) => re.test(s)
}
