// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import { checkLines, normaliseLines, priceLines, savingsFor, whyNoSavings, type PackOption } from "../hampers.ts"

const PACKS: PackOption[] = [
  { variantId: "v_ubtan", productTitle: "Herbal Body Ubtan", variantTitle: "100 g Jar", unitPaise: 34900, published: true },
  { variantId: "v_tila", productTitle: "Tila Abhyanga Oil", variantTitle: "100 mL", unitPaise: 39900, published: true },
  { variantId: "v_free", productTitle: "Unpriced", variantTitle: "x", unitPaise: null, published: true },
  { variantId: "v_draft", productTitle: "Draft", variantTitle: "x", unitPaise: 10000, published: false },
]

test("normalise drops blank rows, clamps quantity, clears variant on accessories", () => {
  const lines = normaliseLines([
    { kind: "variant", variantId: "v_ubtan", label: "Ubtan", quantity: 250 },
    { kind: "accessory", variantId: "v_tila", label: " Jute bag ", quantity: 0 },
    { kind: "accessory", label: "" },
    { kind: "variant", variantId: "" },
  ])
  assert.deepEqual(lines, [
    { kind: "variant", variantId: "v_ubtan", label: "Ubtan", quantity: 99 },
    { kind: "accessory", variantId: null, label: "Jute bag", quantity: 1 },
  ])
  assert.deepEqual(normaliseLines("x"), [])
})

test("checkLines catches unknown and repeated packs", () => {
  assert.deepEqual(checkLines([], PACKS), ["A hamper needs at least one line."])
  const p = checkLines(
    [
      { kind: "variant", variantId: "v_ubtan", label: "", quantity: 1 },
      { kind: "variant", variantId: "v_ubtan", label: "", quantity: 1 },
      { kind: "variant", variantId: "v_gone", label: "", quantity: 1 },
    ],
    PACKS
  )
  assert.equal(p.length, 2)
})

test("saving is shown only when switched on and every safeguard holds", () => {
  const lines = priceLines(
    [
      { kind: "variant", variantId: "v_ubtan", label: "", quantity: 2 },
      { kind: "variant", variantId: "v_tila", label: "", quantity: 1 },
      { kind: "accessory", variantId: null, label: "Jute bag", quantity: 1 },
    ],
    PACKS
  )
  // 2 × 349 + 399 = 1097; hamper 999 → save 98 (9%). The bag never counts.
  assert.deepEqual(savingsFor(true, 99900, lines), { separatePaise: 109700, savePaise: 9800, percent: 9 })
  assert.equal(savingsFor(false, 99900, lines), null)
  assert.equal(savingsFor(true, null, lines), null)
  assert.equal(savingsFor(true, 109700, lines), null)
  assert.equal(whyNoSavings(99900, lines), null)
})

test("one unpriced or unpublished line hides the saving", () => {
  for (const id of ["v_free", "v_draft"]) {
    const lines = priceLines(
      [
        { kind: "variant", variantId: "v_ubtan", label: "", quantity: 3 },
        { kind: "variant", variantId: id, label: "", quantity: 1 },
      ],
      PACKS
    )
    assert.equal(savingsFor(true, 50000, lines), null)
    assert.ok(whyNoSavings(50000, lines))
  }
})

test("accessories alone never make a saving", () => {
  const lines = priceLines([{ kind: "accessory", variantId: null, label: "Comb", quantity: 1 }], PACKS)
  assert.equal(savingsFor(true, 100, lines), null)
  assert.match(whyNoSavings(100, lines) ?? "", /only accessories/)
})

test("a sold-out line hides the saving", () => {
  const packs: PackOption[] = PACKS.map((p) => (p.variantId === "v_tila" ? { ...p, inStock: false } : p))
  const lines = priceLines([{ kind: "variant", variantId: "v_ubtan", label: "", quantity: 2 }, { kind: "variant", variantId: "v_tila", label: "", quantity: 1 }], packs)
  assert.equal(savingsFor(true, 50000, lines), null)
  assert.match(whyNoSavings(50000, lines) ?? "", /sold out/)
})
