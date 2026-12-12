// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import { coreName, contentGaps, slugOf, type ContentPage, type CrawlEvidence } from "../content-gaps.ts"
import { renderLinks, type Link, type LinkProduct, type Registry } from "../ingredient-links.ts"

const guide = (slug: string, name: string, source: string, published = true, original = true) => ({ slug, name, published, original, match: { source, flags: "i" } })

const REGISTRY: Registry = {
  guides: [
    guide("multani-mitti", "Multani Mitti", "\\bmultani mitti\\b"),
    guide("neem", "Neem", "\\bneem\\b"),
    guide("besan", "Besan", "\\bbesan\\b|gram flour"),
    guide("barley", "Barley", "\\bbarley\\b|\\bjau\\b", false, false),
  ],
  holds: { productPages: ["held-ubtan"], guidePages: ["multani-mitti"] },
}
const NO_HOLDS: Registry = { ...REGISTRY, holds: { productPages: [], guidePages: [] } }

const product = (id: string, handle: string, title: string, lines: string[], status = "published"): LinkProduct => ({
  id,
  handle,
  title,
  status,
  lines,
  variants: [{ id: `${id}-v`, sku: null, title: "100 g" }],
})
const link = (productId: string, guide: string, listedName: string, renderedChangedAt: string | null = null) => ({
  productId,
  guide,
  listedName,
  variantIds: null,
  state: "active" as const,
  renderedChangedAt,
})

const CRAWL_AT = "2026-12-12T01:00:00.000Z"
/** A crawl that saw exactly what the links render, plus the given content pages. */
const crawlOf = (links: Link[], products: LinkProduct[], registry: Registry, extra: Partial<CrawlEvidence> = {}): CrawlEvidence => {
  const seen = new Set<string>()
  const pages = new Set<string>(products.map((p) => `/shop/${p.handle}`))
  for (const g of registry.guides) pages.add(`/ingredients/${g.slug}`)
  for (const [path, lines] of renderLinks(links, products, registry)) {
    for (const l of lines) {
      if (path.startsWith("/shop/")) seen.add(`${path}|/ingredients/${l.slice(l.lastIndexOf(" → ") + 3).split(/[ (]/)[0]}`)
      else seen.add(`${path}|/shop/${l.split(" as ")[0]}`)
    }
  }
  return { at: CRAWL_AT, pages, links: seen, ...extra }
}
const run = (links: Array<Link & { renderedChangedAt?: string | null }>, products: LinkProduct[], registry: Registry, crawl: CrawlEvidence | null, content: ContentPage[] | null = []) =>
  contentGaps({ links, products, registry, rendered: renderLinks(links, products, registry), crawl, content })

test("a missing guide shared by two products is ONE item listing both, with the next step worked out from existing content", () => {
  const products = [
    product("p1", "face-glow", "Face Glow Pack", ["Turmeric Powder", "Besan"]),
    product("p2", "body-glow", "Body Glow Ubtan", ["Turmeric (Haldi) Powder"]),
    product("p3", "draft-thing", "Draft Thing", ["Turmeric Powder"], "draft"),
  ]
  const links = [link("p1", "besan", "Besan")]
  let out = run(links, products, NO_HOLDS, crawlOf(links, products, NO_HOLDS))
  assert.deepEqual(out.map((f) => f.key), ["content_gap:guide:turmeric"])
  const f = out[0]
  assert.equal(f.title, "Missing guide: Turmeric")
  assert.equal(f.status, "pending")
  assert.equal(f.step, "write")
  assert.match(f.detail, /^2 products: Face Glow Pack \(“Turmeric Powder”\), Body Glow Ubtan \(“Turmeric \(Haldi\) Powder”\)\. Existing content: none found\.$/)
  assert.doesNotMatch(f.detail, /Draft Thing/) /* draft products are not public */
  assert.match(f.nextAction, /^Write — a Turmeric guide/)

  /* An article already names it in its title: improve, and the article is listed. Related-card headings further down do not count. */
  const articles = [
    { path: "/knowledge/turmeric-ginger-kadha", title: "Turmeric & Ginger Kadha — Recipe", h1: "Turmeric & Ginger Kadha" },
    { path: "/knowledge/unrelated", title: "Vata Dosha", h1: "Vata Dosha" },
  ]
  out = run(links, products, NO_HOLDS, crawlOf(links, products, NO_HOLDS), articles)
  assert.equal(out[0].step, "improve")
  assert.match(out[0].detail, /Existing content: \/knowledge\/turmeric-ginger-kadha \(“Turmeric & Ginger Kadha — Recipe”\)\./)
  assert.match(out[0].nextAction, /^Improve — build a Turmeric guide from the existing content/)

  /* The article is still found when the crawl has no links stored; with no pages stored, content is "not known", never "none". */
  assert.equal(run(links, products, NO_HOLDS, null, articles).find((f) => f.key === "content_gap:guide:turmeric")?.step, "improve")
  const unknownContent = run(links, products, NO_HOLDS, null, null).find((f) => f.key === "content_gap:guide:turmeric")!
  assert.match(unknownContent.detail, /Existing content: not known yet/)
})

test("a held link is deferred: the missing guide behind a held product, and a held guide page that differs from the approved links", () => {
  /* Barley has a draft guide; the only product listing it is held. */
  const products = [
    product("u", "held-ubtan", "Held Ubtan", ["Barley (Jau) Powder", "Neem Powder"]),
    product("b", "beet", "Beet Pack", ["Multani Mitti", "Besan"]),
    product("c", "clay", "Clay Mask", ["Multani Mitti"]),
  ]
  const links = [link("u", "barley", "Barley (Jau) Powder"), link("u", "neem", "Neem Powder"), link("b", "multani-mitti", "Multani Mitti"), link("b", "besan", "Besan"), link("c", "multani-mitti", "Multani Mitti")]
  const crawl = crawlOf(links, products, REGISTRY)
  /* The held Multani Mitti guide still shows only Beet Pack (it is frozen): Clay Mask's approved link is not on it. */
  crawl.links.delete("/ingredients/multani-mitti|/shop/clay")
  const out = run(links, products, REGISTRY, crawl)
  const by = Object.fromEntries(out.map((f) => [f.key, f]))
  assert.deepEqual(Object.keys(by).sort(), ["content_gap:guide:barley", "content_gap:pages:multani-mitti"])

  assert.equal(by["content_gap:guide:barley"].status, "deferred")
  assert.equal(by["content_gap:guide:barley"].step, "improve")
  assert.match(by["content_gap:guide:barley"].detail, /draft guide “Barley” \(not published\)/)
  assert.match(by["content_gap:guide:barley"].detail, /Held until its review: Held Ubtan\./)
  assert.match(by["content_gap:guide:barley"].nextAction, /stay off held pages until the hold is lifted/)

  assert.equal(by["content_gap:pages:multani-mitti"].status, "deferred")
  assert.match(by["content_gap:pages:multani-mitti"].detail, /guide → Clay Mask: approved but not on \/ingredients\/multani-mitti \(held page\)/)
})

test("an ingredient a published guide covers, with no approved link: one 'link' item per guide", () => {
  const products = [product("a", "a", "Hair Wash", ["Neem Powder"]), product("b", "b", "Face Wash", ["Neem Leaf Powder"])]
  const out = run([], products, NO_HOLDS, crawlOf([], products, NO_HOLDS))
  assert.deepEqual(out.map((f) => [f.key, f.status, f.step]), [["content_gap:link:neem", "pending", "link"]])
  assert.match(out[0].detail, /matches 2 listed ingredients with no approved link: Hair Wash \(“Neem Powder”\), Face Wash \(“Neem Leaf Powder”\)/)
})

test("live pages vs the approved links: matching → nothing; missing or extra → pending; no evidence → unknown", () => {
  const products = [product("a", "a", "Hair Wash", ["Neem Powder"])]
  const links = [link("a", "neem", "Neem Powder", "2026-12-10T05:00:00.000Z")]

  assert.deepEqual(run(links, products, NO_HOLDS, crawlOf(links, products, NO_HOLDS)), [])

  let crawl = crawlOf(links, products, NO_HOLDS)
  crawl.links.delete("/shop/a|/ingredients/neem")
  crawl.links.add("/ingredients/besan|/shop/a")
  let out = run(links, products, NO_HOLDS, crawl)
  assert.deepEqual(out.map((f) => [f.key, f.status]), [["content_gap:pages:besan", "pending"], ["content_gap:pages:neem", "pending"]])
  assert.match(out[1].detail, /Hair Wash → guide: approved but not on \/shop\/a/)
  assert.match(out[0].detail, /guide → Hair Wash: on \/ingredients\/besan but not in the approved links/)

  /* A page the crawl did not see, and a link approved after the crawl: unknown, not a gap. */
  crawl = crawlOf(links, products, NO_HOLDS)
  crawl.pages.delete("/ingredients/neem")
  crawl.links.delete("/ingredients/neem|/shop/a")
  out = run(links, products, NO_HOLDS, crawl)
  assert.deepEqual(out.map((f) => [f.key, f.status]), [["content_gap:pages:neem", "unknown"]])
  assert.match(out[0].detail, /\/ingredients\/neem was not in the last crawl/)

  const late = [link("a", "neem", "Neem Powder", "2026-12-12T06:00:00.000Z")]
  crawl = crawlOf([], products, NO_HOLDS)
  out = run(late, products, NO_HOLDS, crawl)
  assert.deepEqual(out.map((f) => [f.key, f.status]), [["content_gap:pages:neem", "unknown"]])
  assert.match(out[0].detail, /approved after the last crawl/)

  /* No crawl at all: one unknown item, and the guide checks still run. */
  out = run([], [product("t", "t", "Tea", ["Turmeric Powder"])], NO_HOLDS, null)
  assert.deepEqual(out.map((f) => [f.key, f.status]), [["content_gap:guide:turmeric", "pending"], ["content_gap:crawl", "unknown"]])
})

test("production today: every line is linked, so the only gaps are the two draft guides behind the held Ubtan", () => {
  const reg: Registry = {
    guides: [
      guide("masoor-dal", "Masoor Dal", "\\bmasoor\\b"),
      guide("neem", "Neem", "\\bneem\\b"),
      guide("rice", "Rice", "\\brice\\b", false, false),
      guide("barley", "Barley", "\\bbarley\\b|\\bjau\\b", false, false),
      guide("sesame-oil", "Sesame Oil", "\\bsesame\\b|\\btil\\b"),
    ],
    holds: { productPages: ["herbal-body-ubtan"], guidePages: [] },
  }
  const products = [product("u", "herbal-body-ubtan", "Herbal Body Ubtan", ["Masoor Dal Powder", "Rice Powder", "Barley (Jau) Powder", "White Sesame (Safed Til) Powder", "Neem Powder"])]
  const links = [
    link("u", "masoor-dal", "Masoor Dal Powder"),
    link("u", "rice", "Rice Powder"),
    link("u", "barley", "Barley (Jau) Powder"),
    link("u", "sesame-oil", "White Sesame (Safed Til) Powder"),
    link("u", "neem", "Neem Powder"),
  ]
  const out = run(links, products, reg, crawlOf(links, products, reg))
  assert.deepEqual(out.map((f) => [f.key, f.status, f.step]), [
    ["content_gap:guide:barley", "deferred", "improve"],
    ["content_gap:guide:rice", "deferred", "improve"],
  ])
})

test("names and keys", () => {
  assert.equal(coreName("Turmeric Powder (Haldi)"), "Turmeric")
  assert.equal(coreName("Cold-Pressed Sesame Seed Oil"), "Sesame")
  assert.equal(coreName("Powder"), "Powder")
  assert.equal(slugOf("Safed Til / White Sesame"), "safed-til-white-sesame")
  assert.ok(slugOf("x".repeat(80)).length <= 40)
})
