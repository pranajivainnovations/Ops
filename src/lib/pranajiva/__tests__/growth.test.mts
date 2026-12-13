// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import { buildWorkspace, improvementsForProduct, linkDirections, outcomeWords, readinessForProduct, type ImprovementRow, type WorkspaceInput } from "../growth.ts"

const NOW = new Date("2026-12-13T06:00:00Z")
const PAGE = "https://pranajiva.in/shop/beetroot-face-pack"
const HOLD = "IV-6 measurement: the Beetroot Face Pack page stays unchanged until the owner releases it at the 5 Jan 2027 review."

const iv = (over: Partial<ImprovementRow>): ImprovementRow => ({
  id: "iv-1",
  number: 6,
  title: "Beetroot page answers",
  status: "proposed",
  targets: [PAGE],
  ownerId: null,
  implementedAt: null,
  verifiedAt: null,
  rolledBackAt: null,
  closeDecision: null,
  expectedOutcome: null,
  events: [{ kind: "created", from: null, to: "proposed", note: null, actor: "u-anita", at: "2026-11-20T05:00:00Z" }],
  snapshots: [],
  ...over,
})

const base = (over: Partial<WorkspaceInput> = {}): WorkspaceInput => ({
  siteUrl: "https://pranajiva.in",
  geoBase: "/seo/pranajiva/geo",
  product: { id: "prod_1", handle: "beetroot-face-pack", title: "Beetroot Face Pack", priority: "P1", hold: null },
  guides: ["beetroot", "besan"],
  catalogue: { blockers: [], improvements: [], unknown: [], feedLine: "", feedClear: true },
  visibility: [],
  geoReadiness: [],
  linkChanges: [],
  rendered: new Map(),
  improvements: [],
  people: { "u-anita": "Anita", "u-ravi": "Ravi" },
  ...over,
})

const one = (i: WorkspaceInput) => {
  const w = buildWorkspace(i, NOW)
  assert.equal(w.items.length, 1, JSON.stringify(w.items, null, 1))
  return w.items[0]
}

test("workflow: finding → assignment → approval → publication → outcome review", () => {
  // Finding: a readiness gap on one of the product's guides, nobody on it yet.
  const finding = { id: "r1", key: "content_gap:guide:besan", area: "Content", title: "Besan has no published guide", status: "pending" as const, statusDetail: "Mapped on 2 products", owner: null, dueOn: null, overdue: false, nextAction: "Write the guide", link: null }
  let it = one(base({ geoReadiness: [finding] }))
  assert.equal(it.stage, "finding")
  assert.equal(it.owner, null)
  assert.equal(it.link, "/seo/pranajiva/geo/readiness#r1")

  // Assignment.
  it = one(base({ geoReadiness: [{ ...finding, owner: { id: "u-ravi", name: "Ravi" }, dueOn: "2026-12-20" }] }))
  assert.equal(it.stage, "assigned")
  assert.equal(it.owner, "Ravi")

  // The improvement made for it: proposed, then approved (approval history shows who and when).
  it = one(base({ improvements: [iv({ ownerId: "u-ravi" })] }))
  assert.equal(it.stage, "awaiting_approval")
  const approved = iv({ ownerId: "u-ravi", status: "approved", events: [...iv({}).events, { kind: "status", from: "proposed", to: "approved", note: null, actor: "u-anita", at: "2026-11-21T05:00:00Z" }] })
  it = one(base({ improvements: [approved] }))
  assert.equal(it.stage, "approved")
  assert.deepEqual(it.history.map((h) => `${h.what} by ${h.by}`), ["Proposed by Anita", "Status → approved by Anita"])

  // Publication with a baseline frozen before it: measuring, next comparison named.
  const live = iv({
    ...approved,
    status: "implemented",
    implementedAt: "2026-12-10T06:00:00Z",
    snapshots: [{ milestone: "baseline", revision: 1, retrospective: false, asOf: "2026-12-09T18:00:00Z", body: {} }],
  })
  it = one(base({ improvements: [live] }))
  assert.equal(it.stage, "published")
  assert.equal(it.evidenceState, "current")
  assert.match(it.nextAction, /7-day comparison due 2026-12-18/)
  assert.match(it.evidence.join(" "), /Baseline frozen 2026-12-09 \(rev 1\)/)

  // Outcome review: the 28-day comparison frozen → reviewed, with its labels in words.
  const day = (m: "day7" | "day14" | "day28", body: unknown) => ({ milestone: m, revision: 1, retrospective: false, asOf: "2027-01-08T00:00:00Z", body })
  const reviewed = iv({
    ...live,
    snapshots: [
      ...live.snapshots,
      day("day7", {}),
      day("day14", {}),
      day("day28", { search: { google: { pages: [{ label: "improved" }] }, bing: { pages: [{ label: "insufficient" }] } }, geo: [{ label: "unchanged" }] }),
    ],
  })
  it = one(base({ improvements: [reviewed] }, ), )
  assert.equal(buildWorkspace(base({ improvements: [reviewed] }), new Date("2027-01-10T06:00:00Z")).items[0].stage, "reviewed")
  const later = buildWorkspace(base({ improvements: [reviewed] }), new Date("2027-01-10T06:00:00Z")).items[0]
  assert.equal(later.outcome, "28-day: search improved (partly insufficient) · AI answers unchanged")
  assert.match(later.nextAction, /Record the decision/)

  // Closed with the owner's decision.
  it = one(base({ improvements: [iv({ ...reviewed, status: "closed", closeDecision: "kept" })] }))
  assert.equal(it.stage, "closed")
  assert.equal(it.status, "Closed — kept")
})

test("a held product: page-changing work is Deferred with the hold's words; live measurement continues", () => {
  const w = buildWorkspace(
    base({
      product: { id: "prod_1", handle: "beetroot-face-pack", title: "Beetroot Face Pack", priority: "P1", hold: HOLD },
      catalogue: { blockers: [], improvements: [{ key: "faq", kind: "improvement", reason: "No FAQs", variant: null, where: { label: "FAQs", anchor: "faqs" }, source: "product record" }], unknown: [], feedLine: "", feedClear: true },
      visibility: [{ key: "geo", label: "GEO mentions & citations", scope: "page", cells: [{ offer: null, status: "attention", headline: "Not cited", evidence: [], source: "GEO runs", checkedAt: "2026-12-07T00:00:00Z" }] }],
      linkChanges: [{ id: "c1", action: "add", guide: "besan", state: "draft", proposedBy: "u-ravi", proposedAt: "2026-12-12T05:00:00Z", decidedBy: null, decidedAt: null, decisionNote: null, selfApproved: null }],
      improvements: [
        iv({ id: "a", number: 15, status: "approved" }),
        iv({ id: "b", number: 6, status: "implemented", implementedAt: "2026-12-10T06:00:00Z", snapshots: [{ milestone: "baseline", revision: 1, retrospective: false, asOf: "2026-12-09T00:00:00Z", body: {} }] }),
      ],
    }),
    NOW
  )
  const deferred = w.items.filter((i) => i.stage === "deferred")
  assert.deepEqual(deferred.map((i) => i.key).sort(), ["catalogue:faq", "improvement:a", "links:c1", "visibility:geo:page"])
  for (const d of deferred) {
    assert.equal(d.heldBy, HOLD)
    assert.match(d.status, /^Deferred/)
  }
  assert.equal(w.items.find((i) => i.key === "improvement:b")!.stage, "published")
  assert.equal(w.held, true)
  assert.equal(w.counts.deferred, 4)
})

test("readiness items deferred in their own list stay Deferred", () => {
  const it = one(base({ geoReadiness: [{ id: "r2", key: "content_gap:guide:beetroot", area: "Content", title: "Beetroot guide held", status: "deferred", statusDetail: "Held until the 5 Jan review", owner: null, dueOn: null, overdue: false, nextAction: null, link: null }] }))
  assert.equal(it.stage, "deferred")
  assert.equal(it.status, "Deferred — Held until the 5 Jan review")
})

test("missing and delayed evidence is visible, never a blank", () => {
  const w = buildWorkspace(
    base({
      catalogue: null,
      geoReadiness: [{ id: "r3", key: "content_gap:link:beetroot-face-pack", area: "Content", title: "Link check", status: "unknown", statusDetail: "Crawl unavailable", owner: null, dueOn: null, overdue: false, nextAction: null, link: null }],
      visibility: [{ key: "merchant", label: "Merchant Center approval", scope: "offer", cells: [{ offer: "PJ-BFP-100-JAR", status: "not_connected", headline: "Not connected", evidence: [], source: "Merchant Center", checkedAt: null }] }],
      improvements: [iv({ status: "implemented", implementedAt: "2026-11-20T06:00:00Z", snapshots: [{ milestone: "baseline", revision: 1, retrospective: false, asOf: "2026-11-19T00:00:00Z", body: {} }, { milestone: "day7", revision: 1, retrospective: false, asOf: "2026-11-28T00:00:00Z", body: {} }] })],
    }),
    NOW
  )
  assert.deepEqual(w.unavailable, ["Catalogue checks"])
  const by = (k: string) => w.items.find((i) => i.key === k)!
  assert.equal(by("unavailable:Catalogue checks").evidenceState, "missing")
  assert.equal(by("readiness:content_gap:link:beetroot-face-pack").evidenceState, "missing")
  assert.equal(by("visibility:merchant:PJ-BFP-100-JAR").status, "Source not connected")
  const live = by("improvement:iv-1")
  assert.equal(live.evidenceState, "delayed")
  assert.match(live.evidence.join(" "), /14-day comparison was due 2026-12-05 and is not frozen yet/)
  assert.equal(live.outcome, "7-day: no comparable data in the window")
  assert.equal(w.evidenceGaps, 4)
})

test("a baseline frozen after the change went live is flagged", () => {
  const it = one(base({ improvements: [iv({ status: "implemented", implementedAt: "2026-12-10T06:00:00Z", snapshots: [{ milestone: "baseline", revision: 2, retrospective: true, asOf: "2026-12-11T00:00:00Z", body: {} }] })] }))
  assert.equal(it.evidenceState, "stale")
  assert.match(it.evidence[1], /retrospective — AFTER the change went live/)
})

test("an overdue readiness item is delayed; an approved link live both ways shows its decision", () => {
  const w = buildWorkspace(
    base({
      geoReadiness: [{ id: "r4", key: "beetroot-face-pack-photos", area: "Website", title: "Photos", status: "pending", statusDetail: null, owner: { id: "u", name: "Ravi" }, dueOn: "2026-12-01", overdue: true, nextAction: "Shoot", link: null }],
      linkChanges: [{ id: "c2", action: "add", guide: "beetroot", state: "approved", proposedBy: "u-ravi", proposedAt: "2026-12-11T05:00:00Z", decidedBy: "u-ravi", decidedAt: "2026-12-11T06:00:00Z", decisionNote: null, selfApproved: true }],
      rendered: new Map([
        ["/shop/beetroot-face-pack", ["beetroot → beetroot"]],
        ["/ingredients/beetroot", ["beetroot-face-pack as “Beetroot”"]],
      ]),
    }),
    NOW
  )
  const r = w.items.find((i) => i.key === "readiness:beetroot-face-pack-photos")!
  assert.equal(r.evidenceState, "delayed")
  assert.match(r.status, /overdue \(due 2026-12-01\)/)
  const l = w.items.find((i) => i.key === "links:c2")!
  assert.equal(l.status, "Approved — live both ways")
  assert.equal(l.owner, "Ravi")
  assert.deepEqual(l.history.map((h) => h.what), ["Proposed (add → beetroot)", "Approved (own proposal)"])
})

test("held product page: forward links to new guides are deferred, reverse links live (the Beetroot case)", () => {
  const approved = (id: string, guide: string) => ({ id, action: "add", guide, state: "approved" as const, proposedBy: "file", proposedAt: "2026-12-10T00:00:00Z", decidedBy: "owner", decidedAt: "2026-12-12T00:00:00Z", decisionNote: null, selfApproved: false })
  const rendered = new Map([
    // the storefront rule: a held product page links only to the original guides (Multani Mitti here)
    ["/shop/beetroot-face-pack", ["multani mitti → multani-mitti (100 g Jar only)"]],
    ["/ingredients/beetroot", ["beetroot-face-pack as “Beetroot powder”"]],
    ["/ingredients/besan", ["herbal-body-ubtan as “Besan”", "beetroot-face-pack as “Besan”"]],
    ["/ingredients/multani-mitti", ["beetroot-face-pack as “Multani mitti”"]],
  ])
  const w = buildWorkspace(
    base({
      product: { id: "prod_1", handle: "beetroot-face-pack", title: "Beetroot Face Pack", priority: "P1", hold: HOLD },
      linkChanges: [approved("b", "beetroot"), approved("s", "besan"), approved("m", "multani-mitti")],
      rendered,
    }),
    NOW
  )
  const by = (k: string) => w.items.find((i) => i.key === k)!
  for (const k of ["links:b", "links:s"]) {
    assert.equal(by(k).stage, "deferred")
    assert.equal(by(k).status, "Approved — forward link deferred (product held); reverse link live")
    assert.equal(by(k).heldBy, HOLD)
    assert.match(by(k).evidence[0], /Forward .*: deferred — product page held/)
    assert.match(by(k).evidence[1], /Reverse .*: live/)
  }
  assert.equal(by("links:m").status, "Approved — live both ways")
  assert.equal(by("links:m").stage, "published")
  assert.deepEqual(linkDirections(rendered, "beetroot-face-pack", "multani-mitti"), { forward: true, reverse: true })
  // unknown when the registry cannot be read
  const u = buildWorkspace(base({ linkChanges: [approved("b", "beetroot")], rendered: null }), NOW).items[0]
  assert.equal(u.status, "Approved — live state unknown")
  assert.equal(u.evidenceState, "missing")
  // a later approval supersedes the earlier one for the same guide
  const later = { ...approved("b2", "beetroot"), decidedAt: "2026-12-13T00:00:00Z" }
  const sup = buildWorkspace(base({ linkChanges: [approved("b", "beetroot"), later], rendered }), NOW).items.find((i) => i.key === "links:b")!
  assert.equal(sup.status, "Approved — superseded by a later change")
})

test("matching: only this product's page and its guides' gaps", () => {
  const rows = [iv({ id: "x", targets: [PAGE + "/"] }), iv({ id: "y", targets: ["https://pranajiva.in/shop/beetroot-face-pack-mini"] }), iv({ id: "z", targets: ["https://pranajiva.in/ingredients/beetroot"] })]
  assert.deepEqual(improvementsForProduct(rows, PAGE).map((r) => r.id), ["x"])
  const r = (key: string) => ({ id: key, key, area: "Content", title: "t", status: "pending" as const, statusDetail: null, owner: null, dueOn: null, overdue: false, nextAction: null, link: null })
  const got = readinessForProduct([r("content_gap:guide:besan"), r("content_gap:guide:barley"), r("content_gap:crawl"), r("misc")], { id: "prod_1", handle: "beetroot-face-pack" }, ["besan"])
  assert.deepEqual(got.map((x) => x.key), ["content_gap:guide:besan"])
})

test("ordering puts work that needs a person first and counts every stage", () => {
  const w = buildWorkspace(
    base({
      improvements: [iv({ id: "c", status: "closed", implementedAt: "2026-11-01T00:00:00Z", closeDecision: "kept" }), iv({ id: "p", status: "proposed" })],
      geoReadiness: [{ id: "f", key: "beetroot-face-pack-x", area: "A", title: "t", status: "pending", statusDetail: null, owner: null, dueOn: null, overdue: false, nextAction: null, link: null }],
    }),
    NOW
  )
  assert.deepEqual(w.items.map((i) => i.stage), ["finding", "awaiting_approval", "closed"])
  assert.equal(w.counts.finding + w.counts.awaiting_approval + w.counts.closed, 3)
  assert.equal(outcomeWords(null), "no comparable data in the window")
})
