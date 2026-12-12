// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import { assessVisibility, proposalText, type VisibilityEvidence } from "../visibility.ts"

/* Mirrors the production records for Beetroot Face Pack on 12 Dec 2026 (read-only peek). */
const NOW = new Date("2026-12-12T16:00:00Z")
const URL = "https://pranajiva.in/shop/beetroot-face-pack"
const JAR = "PJ-BFP-100-JAR"
const REFILL = "PJ-BFP-250-REFILL"

const beetroot = (): VisibilityEvidence => ({
  pageUrl: URL,
  offers: [
    { sku: JAR, title: "100 g Jar" },
    { sku: REFILL, title: "250 g Refill" },
  ],
  crawl: {
    lastCrawlAt: "2026-12-12T01:05:00Z",
    page: { status: 200, inSitemap: true, canonical: URL, robots: "index, follow, max-image-preview:large", checkedAt: "2026-12-12T01:02:03Z" },
    findings: [],
  },
  indexnow: {
    keySet: true,
    lastScanAt: "2026-12-12T15:20:00Z",
    url: { inSitemap: true, lastmod: "2026-12-08T17:18:23Z", state: "idle", lastSentAt: "2026-12-08T17:40:06Z", lastError: null },
    lastSubmission: { at: "2026-12-08T17:40:06Z", ok: true, status: 200 },
  },
  google: {
    inspection: { at: "2026-12-07T02:10:00Z", verdict: "PASS", coverage: "Submitted and indexed", lastCrawlAt: "2026-11-28T09:00:00Z", googleCanonical: URL, error: null },
    lastInspectionAnyPage: "2026-12-12T02:12:00Z",
    impressions: { google: { impressions: 3, clicks: 0, from: "2026-11-29", to: "2026-12-11" }, bing: null },
    lastSync: { google: "2026-12-12T02:15:00Z", bing: "2026-12-12T02:17:00Z" },
  },
  feed: {
    state: "fresh",
    report: {
      generatedAt: "2026-12-12T15:32:00Z",
      issues: [
        { level: "warning", product: "beetroot-face-pack", sku: JAR, issue: "No packed weight recorded (shipping_weight left out)" },
        { level: "warning", product: "beetroot-face-pack", sku: REFILL, issue: "No packed weight recorded (shipping_weight left out)" },
      ],
      items: [{ id: JAR }, { id: REFILL }],
    },
  },
  geo: {
    questions: [
      { key: "PJ-09", text: "Best beetroot face pack?", answers: [{ provider: "openai", at: "2026-12-07T03:00:00Z", mentioned: false, ownedCitations: 0, pageCited: false, sources: 25 }] },
      { key: "PJ-11", text: "Is PranaJiva good?", answers: [{ provider: "openai", at: "2026-12-07T03:00:00Z", mentioned: false, ownedCitations: 0, pageCited: false, sources: 4 }] },
    ],
  },
  proposal: { keys: ["PJ-09", "PJ-11"], provider: "openai", model: "gpt-x", requests: 6, maxCost: 0.42, monthHeld: 3.1, monthlyCap: 20, runCap: 2, ok: true, blockers: [] },
})

const sig = (e: VisibilityEvidence, key: string, now = NOW) => assessVisibility(e, now).signals.find((s) => s.key === key)!

test("Beetroot pilot: each signal reads its own evidence", () => {
  const r = assessVisibility(beetroot(), NOW)
  const by = Object.fromEntries(r.signals.map((s) => [s.key, s.cells.map((c) => c.status)]))
  assert.deepEqual(by, {
    crawl: ["ok"],
    indexnow: ["ok"],
    google: ["ok"],
    feed: ["ok", "ok"],
    merchant: ["not_connected", "not_connected"],
    geo: ["attention"],
  })
  // Google's last crawl predates the page change: flagged, not hidden.
  assert.ok(sig(beetroot(), "google").cells[0].evidence.some((l) => l.includes("older than the page's last change")))
  // Every cell names a source; checked times present except where no source exists.
  for (const s of r.signals) for (const c of s.cells) {
    assert.ok(c.source.length > 0)
    assert.equal(c.checkedAt === null, c.status === "not_connected")
  }
})

test("offers are separate: a feed error on one size does not touch the other", () => {
  const e = beetroot()
  if (e.feed.state !== "fresh") throw new Error("fixture")
  e.feed.report.issues.push({ level: "error", product: "beetroot-face-pack", sku: REFILL, issue: "Missing price" })
  e.feed.report.items = [{ id: JAR }]
  const cells = sig(e, "feed").cells
  assert.equal(cells.find((c) => c.offer === JAR)!.status, "ok")
  const refill = cells.find((c) => c.offer === REFILL)!
  assert.equal(refill.status, "attention")
  assert.match(refill.headline, /Missing price/)
})

test("feed inclusion is never approval, and IndexNow is never indexing", () => {
  const r = assessVisibility(beetroot(), NOW)
  assert.match(r.signals.find((s) => s.key === "feed")!.caveat!, /not the same as approved/)
  assert.match(r.signals.find((s) => s.key === "indexnow")!.caveat!, /not proof the page is indexed/)
  // A good submission with no inspection: IndexNow ok, Google unknown.
  const e = beetroot()
  e.google!.inspection = null
  assert.equal(sig(e, "indexnow").cells[0].status, "ok")
  assert.equal(sig(e, "google").cells[0].status, "unknown")
  assert.ok(assessVisibility(e, NOW).gaps.some((g) => g.includes("URL Inspection has no record")))
})

test("stale source → Unknown: an old URL inspection", () => {
  const later = new Date("2026-12-25T00:00:00Z") // 18 days after the 7 Dec inspection
  const e = beetroot()
  const g = sig(e, "google", later).cells[0]
  assert.equal(g.status, "unknown")
  assert.match(g.headline, /stale after 14 days/)
  assert.equal(g.checkedAt, "2026-12-07T02:10:00Z")
})

test("missing source → Unknown: the feed report cannot be fetched, or is stale", () => {
  const e = beetroot()
  e.feed = { state: "unavailable", reason: "the storefront could not be reached" }
  for (const c of sig(e, "feed").cells) {
    assert.equal(c.status, "unknown")
    assert.equal(c.checkedAt, null)
  }
  const s = beetroot()
  if (s.feed.state !== "fresh") throw new Error("fixture")
  s.feed = { state: "stale", report: s.feed.report, reason: "the report answered HTTP 502" }
  assert.deepEqual(sig(s, "feed").cells.map((c) => c.status), ["unknown", "unknown"])
})

test("missing crawl, IndexNow and GEO records → Unknown, never OK", () => {
  const e = beetroot()
  e.crawl = null
  e.indexnow!.url = null
  e.geo = { questions: [{ key: "PJ-09", text: "q", answers: [] }] }
  assert.equal(sig(e, "crawl").cells[0].status, "unknown")
  assert.equal(sig(e, "indexnow").cells[0].status, "unknown")
  assert.equal(sig(e, "geo").cells[0].status, "unknown")
  // An old crawl is stale too.
  const old = beetroot()
  assert.equal(sig(old, "crawl", new Date("2026-12-15T00:00:00Z")).cells[0].status, "unknown")
})

test("page changed after the last IndexNow submission → attention", () => {
  const e = beetroot()
  e.indexnow!.url!.lastmod = "2026-12-10T00:00:00Z"
  assert.equal(sig(e, "indexnow").cells[0].status, "attention")
})

test("noindex or a foreign canonical → attention", () => {
  const e = beetroot()
  e.crawl!.page!.robots = "noindex"
  assert.equal(sig(e, "crawl").cells[0].status, "attention")
  const f = beetroot()
  f.crawl!.page!.canonical = "https://pranajiva.in/shop/other"
  assert.match(sig(f, "crawl").cells[0].headline, /canonical points elsewhere/)
})

test("GEO: an own citation counts; the proposal states cost against the caps", () => {
  const e = beetroot()
  e.geo!.questions[0].answers[0].ownedCitations = 1
  e.geo!.questions[0].answers[0].pageCited = true
  assert.equal(sig(e, "geo").cells[0].status, "ok")
  const r = assessVisibility(beetroot(), NOW)
  assert.ok(r.proposal && !("error" in r.proposal))
  const text = proposalText(r.proposal as Exclude<typeof r.proposal, null | { error: string }>)
  assert.match(text, /at most \$0\.4200/)
  assert.match(text, /\$3\.10 of the \$20\.00 cap; per-run cap \$2\.00/)
})

test("Merchant Center approval is always a gap until a source is connected", () => {
  const r = assessVisibility(beetroot(), NOW)
  assert.ok(r.gaps.some((g) => g.startsWith("Merchant Center approval")))
  assert.ok(r.gaps.some((g) => g.startsWith("Bing indexing")))
})
