// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import { canPublish, DEFAULT_CONFIG, describeChanges, isSiteLink, normaliseConfig, validateConfig, type CatalogueEntry } from "../homepage.ts"

const CATALOGUE: CatalogueEntry[] = [
  { handle: "tila-abhyanga-oil", title: "Tila Abhyanga Oil", published: true, isHamper: false, variants: [{ id: "v_tila_100", title: "100 mL" }] },
  { handle: "herbal-body-ubtan", title: "Herbal Body Ubtan", published: true, isHamper: false, variants: [] },
  { handle: "herbal-hair-cleanse-powder", title: "Herbal Hair Cleanse Powder", published: true, isHamper: false, variants: [] },
  { handle: "breast-chest-massage-oil", title: "Breast & Chest Massage Oil", published: true, isHamper: false, variants: [] },
  { handle: "beetroot-face-pack", title: "Beetroot Face Pack", published: true, isHamper: false, variants: [] },
  { handle: "festive-hamper", title: "Festive Hamper", published: true, isHamper: true, variants: [] },
  { handle: "old-thing", title: "Old Thing", published: false, isHamper: false, variants: [] },
]
const ARTICLES = new Set(["multani-mitti-or-besan-face-pack", "why-ginger-chai-curdles", "night-screen-routine-tired-eyes", "ayurvedic-morning-habits-rated"])
const clone = () => structuredClone(DEFAULT_CONFIG)

test("the approved defaults pass every check", () => {
  const issues = validateConfig(DEFAULT_CONFIG, CATALOGUE, ARTICLES)
  assert.deepEqual(issues, [])
  assert.equal(canPublish(issues), true)
})

test("featured default order is the reviewer's order", () => {
  assert.deepEqual(DEFAULT_CONFIG.featured.handles, ["herbal-body-ubtan", "herbal-hair-cleanse-powder", "tila-abhyanga-oil", "breast-chest-massage-oil"])
})

test("normalise fills missing parts with the defaults and never throws", () => {
  assert.deepEqual(normaliseConfig(null), DEFAULT_CONFIG)
  assert.deepEqual(normaliseConfig("nonsense"), DEFAULT_CONFIG)
  const c = normaliseConfig({ hero: { heading: "  New heading  " }, sections: [{ id: "story", visible: false }, { id: "bogus" }] })
  assert.equal(c.hero.heading, "New heading")
  assert.equal(c.hero.primary.href, "/shop")
  assert.equal(c.sections[0].id, "story")
  assert.equal(c.sections[0].visible, false)
  assert.equal(c.sections.length, DEFAULT_CONFIG.sections.length)
})

test("normalise keeps an explicitly emptied list empty, and de-duplicates handles", () => {
  const c = normaliseConfig({ featured: { handles: ["a", "a", "b"] }, routine: { steps: [] } })
  assert.deepEqual(c.featured.handles, ["a", "b"])
  assert.deepEqual(c.routine.steps, [])
})

test("unknown products, hampers in the wrong place and missing articles block publishing", () => {
  const c = clone()
  c.featured.handles = ["nope", "festive-hamper"]
  c.gifts.handles = ["tila-abhyanga-oil"]
  c.reading.items[0].slug = "not-an-article"
  const issues = validateConfig(c, CATALOGUE, ARTICLES)
  assert.equal(canPublish(issues), false)
  assert.equal(issues.filter((i) => i.level === "error").length, 4)
})

test("an unpublished product only warns", () => {
  const c = clone()
  c.featured.handles = ["old-thing"]
  const issues = validateConfig(c, CATALOGUE, ARTICLES)
  assert.equal(canPublish(issues), true)
  assert.equal(issues[0].level, "warn")
})

test("article checks are skipped, with a warning, when the list cannot be read", () => {
  const c = clone()
  c.reading.items[0].slug = "not-an-article"
  const issues = validateConfig(c, CATALOGUE, null)
  assert.equal(canPublish(issues), true)
  assert.ok(issues.some((i) => i.where === "Articles"))
})

test("links must stay on pranajiva.in; images must be uploaded", () => {
  assert.equal(isSiteLink("/shop"), true)
  assert.equal(isSiteLink("https://pranajiva.in/knowledge"), true)
  assert.equal(isSiteLink("//evil.example"), false)
  assert.equal(isSiteLink("https://example.com"), false)
  const c = clone()
  c.hero.primary.href = "https://example.com"
  c.hero.desktopImage = "https://example.com/a.jpg"
  assert.equal(validateConfig(c, CATALOGUE, ARTICLES).filter((i) => i.level === "error").length, 2)
})

test("the hero pack must belong to the hero product", () => {
  const c = clone()
  c.hero.variantId = "v_other"
  assert.equal(canPublish(validateConfig(c, CATALOGUE, ARTICLES)), false)
  c.hero.variantId = "v_tila_100"
  assert.equal(canPublish(validateConfig(c, CATALOGUE, ARTICLES)), true)
})

test("campaign dates are checked", () => {
  const c = clone()
  c.campaign = { ...c.campaign, enabled: true, heading: "Winter routine", cta: { label: "See it", href: "/shop" }, startsAt: "2026-12-20T00:00", endsAt: "2026-12-10T00:00" }
  assert.equal(canPublish(validateConfig(c, CATALOGUE, ARTICLES, new Date("2026-12-01"))), false)
  c.campaign.endsAt = "2027-01-10T00:00"
  const issues = validateConfig(c, CATALOGUE, ARTICLES, new Date("2026-12-01"))
  assert.equal(canPublish(issues), true)
  assert.ok(issues.some((i) => i.message.includes("section is hidden")))
})

test("describeChanges names only the parts that differ", () => {
  const c = clone()
  c.featured.handles = [...c.featured.handles].reverse()
  c.hero.heading = "Different"
  assert.deepEqual(describeChanges(DEFAULT_CONFIG, c), ["hero", "featured products"])
})
