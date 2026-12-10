// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  assessReadiness,
  feedEditLocation,
  parseFeedReport,
  parsePriority,
  type FeedEvidence,
  type FeedReport,
  type ReadinessProduct,
} from "../readiness.ts"

const NOW = new Date("2026-12-10T15:30:00Z")

/** The Beetroot Face Pack as it is today: two sizes, no packed weight on either. */
const beetroot = (over: Partial<ReadinessProduct> = {}): ReadinessProduct => ({
  id: "prod_beet",
  handle: "beetroot-face-pack",
  status: "published",
  description: "A powdered face pack.",
  metadata: {
    brand: "pranajiva",
    directions: "Mix with water. Apply. Rinse.",
    seo_title: "Beetroot Face Pack",
    seo_description: "Powdered beetroot face pack.",
    ingredients: [{ name: "Multani Mitti" }, { name: "Besan" }, { name: "Beetroot Powder" }],
  },
  variants: [
    { id: "v_jar", title: "100 g Jar", sku: "PJ-BFP-100-JAR", pricePaise: 29900, weightGrams: null },
    { id: "v_ref", title: "250 g Refill", sku: "PJ-BFP-250-REFILL", pricePaise: 49900, weightGrams: null },
  ],
  ...over,
})

const report = (issues: FeedReport["issues"], items: string[], generatedAt = "2026-12-10T15:20:00Z"): FeedReport => ({
  generatedAt,
  issues,
  items: items.map((id) => ({ id })),
})

const fresh = (r: FeedReport): FeedEvidence => ({ state: "fresh", report: r })

test("a current report with both sizes in the feed is the only pass", () => {
  const r = assessReadiness(beetroot(), fresh(report([], ["PJ-BFP-100-JAR", "PJ-BFP-250-REFILL"])), NOW)
  assert.equal(r.feedClear, true)
  assert.equal(r.blockers.length, 0)
  assert.equal(r.unknown.length, 0)
  assert.match(r.feedLine, /every size is in the feed/)
  /* Missing packed weight is an improvement per size, never a blocker. */
  assert.deepEqual(r.improvements.map((f) => f.key), ["weight:v_jar", "weight:v_ref"])
  assert.equal(r.improvements[0].variant, "100 g Jar · PJ-BFP-100-JAR")
})

test("a feed error is a Google Shopping blocker naming the size, the reason and where to fix it", () => {
  const r = assessReadiness(
    beetroot(),
    fresh(
      report(
        [
          { level: "error", product: "beetroot-face-pack", sku: "PJ-BFP-250-REFILL", issue: "No INR price" },
          /* The report's page checks append ?variant=SKU to the handle. */
          { level: "error", product: "beetroot-face-pack?variant=PJ-BFP-100-JAR", sku: "PJ-BFP-100-JAR", issue: "Price differs: feed 299.00, page 249.00" },
          { level: "error", product: "herbal-body-ubtan", sku: "PJ-HBU-100", issue: "No SKU" },
          { level: "warning", product: "beetroot-face-pack", sku: "PJ-BFP-100-JAR", issue: "No packed weight recorded (shipping_weight left out)" },
        ],
        ["PJ-BFP-100-JAR"]
      )
    ),
    NOW
  )
  assert.equal(r.feedClear, false)
  /* The refill is held out (a blocker); the jar is in the feed, so its page-check error is unknown, not a blocker. */
  assert.equal(r.blockers.length, 1)
  const price = r.blockers.find((b) => b.reason === "No INR price")!
  assert.equal(price.kind, "blocker")
  assert.equal(price.variant, "250 g Refill · PJ-BFP-250-REFILL")
  assert.deepEqual(price.where, { label: "Price", anchor: "price" })
  assert.equal(price.source, "Merchant feed report")
  const page = r.unknown.find((u) => u.reason.includes("Price differs"))!
  assert.equal(page.kind, "unknown")
  assert.match(page.reason, /^In the Google Shopping feed, but the report's page check could not confirm it/)
  assert.equal(page.where.anchor, null)
  /* Another product's issue and feed warnings are not blockers here. */
  assert.ok(!r.blockers.some((b) => b.reason === "No SKU"))
  assert.match(r.feedLine, /1 blocker, 1 page check unconfirmed \(/)
})

test("an unavailable report is unknown, never a pass", () => {
  const r = assessReadiness(beetroot(), { state: "unavailable", reason: "the storefront could not be reached" }, NOW)
  assert.equal(r.feedClear, false)
  assert.equal(r.blockers.length, 0)
  assert.equal(r.unknown.length, 1)
  assert.match(r.unknown[0].reason, /could not be read \(the storefront could not be reached\)/)
  assert.match(r.feedLine, /unknown/)
})

test("a stale copy is shown as unknown or stale, with its errors, and never as a pass", () => {
  const old = report([{ level: "error", product: "beetroot-face-pack", sku: "PJ-BFP-250-REFILL", issue: "No INR price" }], ["PJ-BFP-100-JAR"], "2026-12-10T10:00:00Z")
  for (const ev of [
    { state: "stale", report: old, reason: "the report answered HTTP 502" } as FeedEvidence,
    /* A "fresh" fetch that returns an old report is stale too. */
    fresh(old),
  ]) {
    const r = assessReadiness(beetroot(), ev, NOW)
    assert.equal(r.feedClear, false)
    assert.equal(r.blockers.length, 0)
    assert.ok(r.unknown.some((u) => u.key === "feed:stale"))
    const carried = r.unknown.find((u) => u.reason.startsWith("No INR price"))!
    assert.match(carried.reason, /as of 10 Dec.*15:30 IST, not current/)
    assert.match(r.feedLine, /not current/)
  }
})

test("a size missing from a current report with no reason given is unknown, not a pass", () => {
  const r = assessReadiness(beetroot(), fresh(report([], ["PJ-BFP-100-JAR"])), NOW)
  assert.equal(r.feedClear, false)
  assert.deepEqual(r.unknown.map((u) => u.key), ["feed:missing:v_ref"])
})

test("a draft is not evaluated for Google Shopping; its missing price and description are improvements", () => {
  const draft = beetroot({
    status: "draft",
    description: null,
    variants: [{ id: "v1", title: "100 g Jar", sku: "PJ-NEW-100", pricePaise: null, weightGrams: 180 }],
  })
  const r = assessReadiness(draft, fresh(report([], [])), NOW)
  assert.equal(r.feedClear, false)
  assert.deepEqual(r.unknown.map((u) => u.key), ["feed:not-published"])
  assert.deepEqual(r.improvements.map((f) => f.key).sort(), ["description", "price:v1"])
})

test("record improvements: directions, search text, ingredients, brand — hampers are not asked for ingredients or directions", () => {
  const bare = beetroot({ metadata: {}, variants: [{ id: "v1", title: "100 g", sku: "S1", pricePaise: 100, weightGrams: 100 }] })
  const keys = assessReadiness(bare, fresh(report([], ["S1"])), NOW).improvements.map((f) => f.key)
  assert.deepEqual(keys.sort(), ["brand", "directions", "ingredients", "seo_description", "seo_title"])

  const hamper = beetroot({
    metadata: { brand: "pranajiva", seo_title: "x", seo_description: "y", contents: ["Herbal Body Ubtan — 100 g glass jar"] },
    variants: [{ id: "v1", title: "Hamper", sku: "S1", pricePaise: 100, weightGrams: 900 }],
  })
  assert.deepEqual(assessReadiness(hamper, fresh(report([], ["S1"])), NOW).improvements, [])
})

test("edit locations follow the feed's reasons", () => {
  assert.equal(feedEditLocation("No real product photo (placeholder only, or every image fails to load)").anchor, "photos")
  assert.equal(feedEditLocation("Image does not load: https://x/y.jpg").anchor, "photos")
  assert.equal(feedEditLocation("No description").anchor, "basics")
  assert.equal(feedEditLocation("Duplicate SKU, shared with another variant").anchor, "sizes")
  assert.equal(feedEditLocation("Product URL answered 500").anchor, null)
})

test("a report in the wrong shape is rejected rather than read as empty", () => {
  assert.equal(parseFeedReport(null), null)
  assert.equal(parseFeedReport({ generatedAt: "x", issues: "nope", items: [] }), null)
  assert.equal(parseFeedReport({ generatedAt: "x", issues: [{ level: "fatal", product: "a", issue: "b" }], items: [] }), null)
  const ok = parseFeedReport({ generatedAt: "2026-12-10T00:00:00Z", issues: [{ level: "error", product: "a", sku: null, issue: "b" }], items: [{ id: "S1" }, { title: "no id" }] })
  assert.deepEqual(ok, { generatedAt: "2026-12-10T00:00:00Z", issues: [{ level: "error", product: "a", sku: null, issue: "b" }], items: [{ id: "S1" }] })
})

test("priority accepts P1–P3 only", () => {
  assert.equal(parsePriority("p1"), "P1")
  assert.equal(parsePriority(" P3 "), "P3")
  assert.equal(parsePriority("P4"), null)
  assert.equal(parsePriority(""), null)
})

test("two-size pages: the report's 'no Product schema' on offers that are in the feed is unknown, not a blocker (10 Dec 2026)", () => {
  const r = assessReadiness(
    beetroot(),
    fresh(
      report(
        [
          { level: "error", product: "beetroot-face-pack", sku: "PJ-BFP-100-JAR", issue: "Product page has no Product schema for this SKU" },
          { level: "error", product: "beetroot-face-pack", sku: "PJ-BFP-250-REFILL", issue: "Product page has no Product schema for this SKU" },
        ],
        ["PJ-BFP-100-JAR", "PJ-BFP-250-REFILL"]
      )
    ),
    NOW
  )
  assert.equal(r.blockers.length, 0)
  assert.equal(r.feedClear, false)
  assert.deepEqual(r.unknown.map((u) => u.key), [
    "page:PJ-BFP-100-JAR:Product page has no Product schema for this SKU",
    "page:PJ-BFP-250-REFILL:Product page has no Product schema for this SKU",
  ])
  assert.match(r.feedLine, /0 blockers, 2 page checks unconfirmed/)
})
