// Run: npm test  (node --test, type stripping; no extra dependencies)
// Production planning with finished-goods stock (Phase 1A): shelf stock first, make-for-stock extras,
// packaging items in pieces. With no options the plan is exactly what it was before stock tracking.
import { test } from "node:test"
import assert from "node:assert/strict"

import { buildPlan, formatAmount, roundUp, type DemandItem, type RawMaterial, type Recipe } from "../production.ts"

const MATERIALS: RawMaterial[] = [
  { id: "m_dal", name: "Masoor dal powder", unit: "g", inStock: 0 },
  { id: "m_rose", name: "Rose petal powder", unit: "g", inStock: 100 },
  { id: "m_jar", name: "100 g jar", unit: "pcs", inStock: 3 },
  { id: "m_label", name: "Label", unit: "pcs", inStock: 0 },
]
const RECIPES: Recipe[] = [{ productHandle: "ubtan", lossPercent: 0, items: [{ rawMaterialId: "m_dal", percent: 80 }, { rawMaterialId: "m_rose", percent: 20 }] }]

const order = (id: string, qty: number, variantId = "v100"): DemandItem => ({
  source: "order",
  sourceId: id,
  variantId,
  productHandle: "ubtan",
  productTitle: "Herbal Body Ubtan",
  amount: variantId === "v250" ? 250 : 100,
  unit: "g",
  sizeLabel: variantId === "v250" ? "250 g Refill" : "100 g",
  qty,
})

const mat = (plan: ReturnType<typeof buildPlan>, id: string) => plan.materials.find((m) => m.rawMaterialId === id)

test("without stock options the plan is unchanged: make everything ordered", () => {
  const plan = buildPlan([order("o1", 2), order("o2", 3)], RECIPES, MATERIALS)
  assert.equal(plan.products.length, 1)
  assert.equal(plan.products[0].qty, 5)
  assert.equal(plan.products[0].fromStock, 0)
  assert.equal(mat(plan, "m_dal")?.needed, 400)
  assert.equal(mat(plan, "m_rose")?.toBuy, 0)
  assert.equal(plan.orders, 2)
})

test("shelf stock is used first and only the rest is made", () => {
  const plan = buildPlan([order("o1", 2), order("o2", 3)], RECIPES, MATERIALS, new Map(), { freeStock: new Map([["v100", 4]]) })
  const line = plan.products[0]
  assert.equal(line.fromStock, 4)
  assert.equal(line.qty, 1)
  assert.equal(mat(plan, "m_dal")?.needed, 80)
})

test("more on the shelf than ordered: nothing to make, nothing to buy", () => {
  const plan = buildPlan([order("o1", 2)], RECIPES, MATERIALS, new Map(), { freeStock: new Map([["v100", 10]]) })
  assert.equal(plan.products[0].qty, 0)
  assert.equal(plan.products[0].fromStock, 2)
  assert.equal(plan.materials.length, 0)
})

test("free stock of one size never covers another size", () => {
  const plan = buildPlan([order("o1", 1, "v250")], RECIPES, MATERIALS, new Map(), { freeStock: new Map([["v100", 10]]) })
  assert.equal(plan.products[0].qty, 1)
  assert.equal(plan.products[0].fromStock, 0)
})

test("make-for-stock extras add to the same size and are marked", () => {
  const plan = buildPlan([order("o1", 2)], RECIPES, MATERIALS, new Map(), {
    freeStock: new Map([["v100", 0]]),
    extras: [{ variantId: "v100", productHandle: "ubtan", productTitle: "Herbal Body Ubtan", sizeLabel: "100 g", amount: 100, unit: "g", qty: 5 }],
  })
  assert.equal(plan.products.length, 1)
  assert.equal(plan.products[0].qty, 7)
  assert.equal(plan.products[0].forStock, 5)
  assert.equal(mat(plan, "m_dal")?.needed, 560)
})

test("extras alone make a plan even with no orders", () => {
  const plan = buildPlan([], RECIPES, MATERIALS, new Map(), {
    extras: [{ variantId: "v250", productHandle: "ubtan", productTitle: "Herbal Body Ubtan", sizeLabel: "250 g Refill", amount: 250, unit: "g", qty: 2 }],
  })
  assert.equal(plan.products[0].qty, 2)
  assert.equal(plan.orders, 0)
  assert.equal(mat(plan, "m_dal")?.needed, 400)
})

test("packaging is counted in whole pieces per unit made, net of reserved", () => {
  const plan = buildPlan([order("o1", 5)], RECIPES, MATERIALS, new Map([["m_jar", 1]]), {
    freeStock: new Map([["v100", 1]]),
    packaging: new Map([["v100", [{ rawMaterialId: "m_jar", qtyPerUnit: 1 }, { rawMaterialId: "m_label", qtyPerUnit: 1.5 }]]]),
  })
  assert.equal(plan.products[0].qty, 4)
  const jar = mat(plan, "m_jar")!
  assert.equal(jar.needed, 4)
  assert.equal(jar.inStock, 2) // 3 in stock, 1 reserved by an open batch
  assert.equal(jar.toBuy, 2)
  assert.equal(mat(plan, "m_label")?.needed, 6) // 1.5 × 4
})

test("pieces round up to whole numbers; grams to one decimal", () => {
  assert.equal(roundUp(2.01, "pcs"), 3)
  assert.equal(roundUp(2, "pcs"), 2)
  assert.equal(roundUp(0, "pcs"), 0)
  assert.equal(roundUp(2.01, "g"), 2.1)
  assert.equal(formatAmount(12, "pcs"), "12 pcs")
})

test("gift lines are ordinary demand: a ₹0 refill is planned like any order line", () => {
  const plan = buildPlan([order("o1", 1, "v100"), order("o1", 1, "v250")], RECIPES, MATERIALS)
  assert.equal(plan.products.length, 2)
  assert.equal(plan.orders, 1)
  assert.equal(mat(plan, "m_dal")?.needed, 280)
})
