// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  applyProposal,
  checkProposal,
  linesOf,
  linkGaps,
  parseRegistry,
  previewProposal,
  renderLinks,
  type Link,
  type LinkProduct,
  type Registry,
} from "../ingredient-links.ts"

const guide = (slug: string, name: string, source: string, original = true, published = true) => ({
  slug,
  name,
  published,
  original,
  match: { source, flags: "i" },
})

/** The registry as the storefront serves it today, trimmed to the guides these tests use. */
const LIVE: Registry = {
  guides: [
    guide("multani-mitti", "Multani Mitti", "\\bmultani mitti\\b"),
    guide("neem", "Neem", "\\bneem\\b"),
    guide("besan", "Besan", "\\bbesan\\b", false),
    guide("rice", "Rice", "\\brice\\b", false, false),
  ],
  holds: { productPages: ["herbal-body-ubtan", "beetroot-face-pack"], guidePages: ["multani-mitti"] },
}
/** The same with holds lifted: the shape the three-product test runs under. */
const OPEN: Registry = { ...LIVE, holds: { productPages: [], guidePages: [] } }

const product = (id: string, handle: string, lines: string[], variants = [{ id: `${id}_v1`, sku: `${id}-1`, title: "100 g" }], status = "published"): LinkProduct => ({
  id,
  handle,
  title: handle,
  status,
  lines,
  variants,
})

const A = product("pa", "test-mitti-a", ["Multani Mitti", "Neem Powder"])
const B = product("pb", "test-mitti-b", ["Multani Mitti", "Rose Water"], [
  { id: "pb_v1", sku: "B-100", title: "100 g" },
  { id: "pb_v2", sku: "B-250", title: "250 g" },
])
const C = product("pc", "test-mitti-c", ["Besan", "Multani Mitti"])
const products = [A, B, C]

const link = (productId: string, g: string, listedName: string, variantIds: string[] | null = null): Link => ({
  productId,
  guide: g,
  listedName,
  variantIds,
  state: "active",
})
const three = [link("pa", "multani-mitti", "Multani Mitti"), link("pb", "multani-mitti", "Multani Mitti"), link("pc", "multani-mitti", "Multani Mitti")]

test("three products sharing Multani Mitti: each appears once on the guide, and each links forward", () => {
  const withDuplicate = [...three, { ...three[0] }]
  const r = renderLinks(withDuplicate, products, OPEN)
  assert.deepEqual(r.get("/ingredients/multani-mitti"), [
    "test-mitti-a as “Multani Mitti”",
    "test-mitti-b as “Multani Mitti”",
    "test-mitti-c as “Multani Mitti”",
  ])
  for (const p of products) assert.deepEqual(r.get(`/shop/${p.handle}`), ["Multani Mitti → multani-mitti"])
})

test("removing one mapping changes exactly two pages: that product and the guide", () => {
  const p = { action: "remove" as const, productId: "pb", guide: "multani-mitti", listedName: null, variantIds: null }
  assert.equal(checkProposal(p, three, products, OPEN), null)
  const pv = previewProposal(p, three, products, OPEN)
  assert.deepEqual(pv.pages.map((d) => d.path), ["/ingredients/multani-mitti", "/shop/test-mitti-b"])
  assert.equal(pv.pages[0].after.length, 2)
  assert.deepEqual(pv.pages[1].after, [])
  /* The row is kept as removed, so its date can move the sitemap. */
  assert.equal(applyProposal(three, p).find((l) => l.productId === "pb")?.state, "removed")
})

test("the live holds refuse the same change: the Multani Mitti guide is held", () => {
  const p = { action: "remove" as const, productId: "pb", guide: "multani-mitti", listedName: null, variantIds: null }
  assert.deepEqual(previewProposal(p, three, products, LIVE).held, ["/ingredients/multani-mitti"])
})

test("a product unpublished drops off the guide and its own page; restored, it comes back identically", () => {
  const before = renderLinks(three, products, OPEN)
  const unpublished = renderLinks(three, [A, { ...B, status: "draft" }, C], OPEN)
  assert.equal(unpublished.get("/ingredients/multani-mitti")?.length, 2)
  assert.equal(unpublished.has("/shop/test-mitti-b"), false)
  assert.deepEqual(renderLinks(three, products, OPEN), before)
})

test("a variant exception: only the chosen size, shown on both pages", () => {
  const p = { action: "update" as const, productId: "pb", guide: "multani-mitti", listedName: "Multani Mitti", variantIds: ["pb_v2"] }
  assert.equal(checkProposal(p, three, products, OPEN), null)
  const pv = previewProposal(p, three, products, OPEN)
  const after = renderLinks(applyProposal(three, p), products, OPEN)
  assert.deepEqual(after.get("/shop/test-mitti-b"), ["Multani Mitti → multani-mitti (250 g only)"])
  assert.ok(after.get("/ingredients/multani-mitti")!.includes("test-mitti-b as “Multani Mitti” (250 g only)"))
  assert.equal(pv.pages.length, 2)
  /* Every size chosen is not an exception, and a size that is not the product's is refused. */
  assert.match(checkProposal({ ...p, variantIds: ["pb_v1", "pb_v2"] }, three, products, OPEN)!, /all sizes/)
  assert.match(checkProposal({ ...p, variantIds: ["pa_v1"] }, three, products, OPEN)!, /not this product's/)
})

test("a renamed or missing line renders in neither direction and is reported as a gap", () => {
  const renamed = [A, { ...B, lines: ["Fuller's Earth", "Rose Water"] }, C]
  const r = renderLinks(three, renamed, OPEN)
  assert.equal(r.get("/ingredients/multani-mitti")?.length, 2)
  assert.equal(r.has("/shop/test-mitti-b"), false)
  assert.deepEqual(linkGaps(three, renamed).map((g) => g.link.productId), ["pb"])
})

test("held product pages link only original guides; unpublished guides link nowhere", () => {
  const ubtan = product("pu", "herbal-body-ubtan", ["Neem Powder", "Rice Powder", "Besan"])
  const links = [link("pu", "neem", "Neem Powder"), link("pu", "rice", "Rice Powder"), link("pu", "besan", "Besan")]
  const r = renderLinks(links, [ubtan], LIVE)
  assert.deepEqual(r.get("/shop/herbal-body-ubtan"), ["Neem Powder → neem"])
  assert.equal(r.has("/ingredients/rice"), false)
  /* Links TO a held product from an unheld guide are allowed, as before. */
  assert.deepEqual(r.get("/ingredients/besan"), ["herbal-body-ubtan as “Besan”"])
})

test("proposals are checked before they become drafts", () => {
  const add = { action: "add" as const, productId: "pa", guide: "neem", listedName: "Neem Powder", variantIds: null }
  assert.equal(checkProposal(add, three, products, OPEN), null)
  assert.match(checkProposal({ ...add, listedName: "Neem" }, three, products, OPEN)!, /not one of this product's/)
  assert.match(checkProposal({ ...add, guide: "nope" }, three, products, OPEN)!, /no ingredient guide/)
  assert.match(checkProposal({ ...add, guide: "multani-mitti", listedName: "Multani Mitti" }, three, products, OPEN)!, /already links/)
  assert.match(checkProposal({ ...add, listedName: "Multani Mitti" }, three, products, OPEN)!, /already links to multani-mitti/)
  assert.match(checkProposal({ ...add, action: "remove" }, three, products, OPEN)!, /no approved link/)
  assert.match(
    checkProposal({ action: "update", productId: "pa", guide: "multani-mitti", listedName: "Multani Mitti", variantIds: null }, three, products, OPEN)!,
    /Nothing would change/
  )
})

test("a link that renders nowhere changes no page, and says so", () => {
  const ubtan = product("pu", "herbal-body-ubtan", ["Rice Powder"])
  const pv = previewProposal({ action: "remove", productId: "pu", guide: "rice", listedName: null, variantIds: null }, [link("pu", "rice", "Rice Powder")], [ubtan], LIVE)
  assert.equal(pv.pages.length, 0)
  assert.ok(pv.notes.some((n) => /No public page changes/.test(n)))
})

test("registry and ingredient lines are parsed defensively", () => {
  assert.equal(parseRegistry(null), null)
  assert.equal(parseRegistry({ guides: [], holds: { productPages: [], guidePages: [] } }), null)
  assert.ok(parseRegistry(JSON.parse(JSON.stringify(LIVE))))
  assert.deepEqual(linesOf([{ name: " Besan ", percent: 40 }, "Neem Powder", 3, null]), ["Besan", "Neem Powder"])
})
