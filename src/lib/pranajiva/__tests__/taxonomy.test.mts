// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  addressBlockers,
  auditTaxonomy,
  buildPreview,
  checkSlug,
  pairKey,
  planPlacements,
  retireBlockers,
  slugify,
  TaxonomyError,
  unpairBlockers,
  type Pillar,
  type Subgroup,
  type Taxonomy,
  type TaxProduct,
} from "../taxonomy.ts"

const pillar = (id: string, name: string, order: number, isActive = true): Pillar => ({
  id, slug: slugify(name), name, tagline: null, description: null, icon: null, bannerUrl: null,
  seoTitle: null, seoDescription: null, displayOrder: order, isActive, showOnHomepage: true, showInNav: true,
})
const subgroup = (id: string, name: string, order: number, isActive = true): Subgroup => ({
  id, slug: slugify(name), name, description: null, icon: null, thumbnailUrl: null,
  seoTitle: null, seoDescription: null, displayOrder: order, isActive, showInNav: true,
})
const product = (id: string, title: string, status = "published", collectionHandle = "glow-care"): TaxProduct => ({
  id, title, handle: slugify(title), status, collectionHandle, collectionTitle: null,
})

/** The starting draft, trimmed: two pillars sharing Massage Oils. */
function base(): Taxonomy {
  return {
    pillars: [pillar("pc", "Personal Care", 2), pillar("w", "Wellness", 3)],
    subgroups: [subgroup("face", "Face Care", 1), subgroup("oils", "Massage Oils", 2), subgroup("breast", "Breast Care", 3)],
    pairs: [
      { pillarId: "pc", subgroupId: "face", displayOrder: 1 },
      { pillarId: "pc", subgroupId: "oils", displayOrder: 2 },
      { pillarId: "w", subgroupId: "oils", displayOrder: 1 },
      { pillarId: "w", subgroupId: "breast", displayOrder: 2 },
    ],
    placements: [
      { productId: "beet", pillarId: "pc", subgroupId: "face", isHome: true },
      { productId: "breast", pillarId: "w", subgroupId: "breast", isHome: true },
      { productId: "breast", pillarId: "pc", subgroupId: "oils", isHome: false },
    ],
    products: [
      product("beet", "Beetroot Face Pack"),
      product("breast", "Breast & Chest Massage Oil"),
      product("draft", "Neem Powder", "draft"),
      product("hamper", "Festive Hamper", "published", "gift-hampers"),
    ],
  }
}

test("slugify makes web-safe addresses", () => {
  assert.equal(slugify("Nutrition & Ayurveda"), "nutrition-and-ayurveda")
  assert.equal(slugify("  Stress & Sleep "), "stress-and-sleep")
  assert.equal(slugify("Café Care!"), "cafe-care")
  assert.equal(slugify("---"), "")
})

test("checkSlug refuses empty and taken addresses", () => {
  assert.equal(checkSlug("Personal Care", ["wellness"], "Pillar"), "personal-care")
  assert.throws(() => checkSlug("!!", [], "Pillar"), TaxonomyError)
  assert.throws(() => checkSlug("Wellness", ["wellness"], "Pillar"), /already used/)
})

test("a placement needs a ticked pair", () => {
  const t = base()
  assert.throws(
    () => planPlacements(t, t.products[2], { home: pairKey("w", "face"), alsoIn: [] }),
    /not paired/
  )
  assert.throws(
    () => planPlacements(t, t.products[2], { home: "garbage", alsoIn: [] }),
    /not paired/
  )
})

test("exactly one home; also-in equal to the home or repeated collapses", () => {
  const t = base()
  const out = planPlacements(t, t.products[1], {
    home: pairKey("w", "breast"),
    alsoIn: [pairKey("w", "breast"), pairKey("pc", "oils"), pairKey("pc", "oils"), ""],
  })
  assert.deepEqual(out, [
    { productId: "breast", pillarId: "w", subgroupId: "breast", isHome: true },
    { productId: "breast", pillarId: "pc", subgroupId: "oils", isHome: false },
  ])
  assert.equal(out.filter((p) => p.isHome).length, 1)
})

test("a live product keeps a home; a draft may be cleared", () => {
  const t = base()
  assert.throws(() => planPlacements(t, t.products[0], { home: "", alsoIn: [] }), /must keep a home/)
  assert.deepEqual(planPlacements(t, t.products[2], { home: "", alsoIn: [] }), [])
  assert.throws(() => planPlacements(t, t.products[2], { home: "", alsoIn: [pairKey("pc", "oils")] }), /home before/)
})

test("gift hampers are never placed", () => {
  const t = base()
  assert.throws(() => planPlacements(t, t.products[3], { home: pairKey("pc", "face"), alsoIn: [] }), /hampers/)
})

test("retiring is blocked only by live products whose home depends on it", () => {
  const t = base()
  assert.deepEqual(retireBlockers(t, "pillar", "w").map((p) => p.id), ["breast"])
  // Personal Care is only an also-in for the oil, but the home of the face pack.
  assert.deepEqual(retireBlockers(t, "pillar", "pc").map((p) => p.id), ["beet"])
  // Massage Oils holds only an also-in: no live home depends on it.
  assert.deepEqual(retireBlockers(t, "subgroup", "oils"), [])
  // A draft's home does not block.
  t.placements.push({ productId: "draft", pillarId: "w", subgroupId: "oils", isHome: true })
  assert.deepEqual(retireBlockers(t, "subgroup", "oils"), [])
})

test("a web address with live products on it cannot change", () => {
  const t = base()
  // Massage Oils shows the live breast oil as an also-in: its address is live.
  assert.deepEqual(addressBlockers(t, "subgroup", "oils").map((p) => p.id), ["breast"])
  assert.deepEqual(addressBlockers(t, "pillar", "pc").map((p) => p.id).sort(), ["beet", "breast"])
  // A draft alone does not make an address live.
  t.placements.push({ productId: "draft", pillarId: "w", subgroupId: "face", isHome: true })
  assert.deepEqual(addressBlockers(t, "subgroup", "face").map((p) => p.id), ["beet"])
})

test("a pair in use by any placement cannot be removed", () => {
  const t = base()
  assert.deepEqual(unpairBlockers(t, "pc", "oils").map((p) => p.id), ["breast"])
  assert.deepEqual(unpairBlockers(t, "w", "oils"), [])
})

test("preview shows active pillars and sub-groups in order, home first, live counted once", () => {
  const t = base()
  t.placements.push({ productId: "beet", pillarId: "pc", subgroupId: "oils", isHome: false })
  const preview = buildPreview(t)
  assert.deepEqual(preview.map((p) => p.pillar.name), ["Personal Care", "Wellness"])
  const pc = preview[0]
  assert.deepEqual(pc.sections.map((s) => s.subgroup.name), ["Face Care", "Massage Oils"])
  assert.equal(pc.liveCount, 2)

  t.subgroups[0].isActive = false
  t.pillars[1].isActive = false
  const after = buildPreview(t)
  assert.deepEqual(after.map((p) => p.pillar.name), ["Personal Care"])
  assert.deepEqual(after[0].sections.map((s) => s.subgroup.name), ["Massage Oils"])
})

test("audit flags live products with no home or a retired home, ignores hampers", () => {
  const t = base()
  assert.deepEqual(
    auditTaxonomy(t).map((f) => [f.level, f.productId ?? null]),
    [["check", "draft"]]
  )
  t.placements = t.placements.filter((p) => p.productId !== "beet")
  t.pillars[1].isActive = false
  const findings = auditTaxonomy(t)
  assert.deepEqual(findings.filter((f) => f.level === "fix").map((f) => f.productId).sort(), ["beet", "breast"])
  assert.ok(findings.every((f) => f.productId !== "hamper"))
})
