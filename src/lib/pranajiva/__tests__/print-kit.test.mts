// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  addressProblems,
  buildKit,
  EMPTY_SETTINGS,
  outstandingPaise,
  firstName,
  personalise,
  selectInserts,
  unknownFields,
  upiUri,
  validVpa,
  buildGuides,
  type KitInsert,
  type KitRecord,
  type KitSettings,
} from "../print-kit.ts"

const SETTINGS: KitSettings = {
  returnName: "PranaJiva Dispatch",
  returnLine1: "1 Example Road",
  returnLine2: "",
  returnCity: "Example City",
  returnState: "Example State",
  returnPincode: "560001",
  returnPhone: "9000000001",
  upiVpa: "pranajiva.test@okexample",
  upiPayeeName: "PranaJiva Test Payee",
}

const recipient = {
  name: "Asha Example",
  line1: "Flat 1, Sample Lane",
  line2: "",
  landmark: "",
  city: "Testpur",
  state: "Karnataka",
  pincode: "560002",
  phone: "+91 90000 00002",
}

const order = (over: Partial<KitRecord> = {}): KitRecord => ({
  kind: "order",
  ref: "#2001",
  refLabel: "Order #2001",
  dateLabel: "9 Dec 2026",
  recipient,
  items: [
    { title: "Hair Cleanse — 100 g Jar", qty: 2, handle: "herbal-hair-cleanse-powder", productTitle: "Herbal Hair Cleanse Powder" },
    { title: "Body Ubtan — 250 g Refill", qty: 1, handle: "herbal-body-ubtan", productTitle: "Herbal Body Ubtan" },
  ],
  dueInPaise: 59800,
  blocked: null,
  ...over,
})

const ins = (o: Partial<KitInsert>): KitInsert => ({
  id: o.id ?? Math.random().toString(36),
  kind: "usage",
  title: "t",
  body: "b",
  audience: "all",
  productHandles: [],
  active: true,
  position: 100,
  endsOn: null,
  ...o,
})

const NOW = new Date("2026-12-09T10:00:00+05:30")

test("outstanding: COD owes, paid owes nothing, cancelled owes nothing, refunded owes nothing", () => {
  assert.equal(outstandingPaise({ status: "placed", paymentStatus: "awaiting", payablePaise: 59800 }), 59800)
  assert.equal(outstandingPaise({ status: "placed", paymentStatus: "paid", payablePaise: 59800 }), 0)
  assert.equal(outstandingPaise({ status: "cancelled", paymentStatus: "awaiting", payablePaise: 59800 }), 0)
  assert.equal(outstandingPaise({ status: "delivered", paymentStatus: "refunded", payablePaise: 59800 }), 0)
})

test("UPI link carries payee, exact INR amount and the reference", () => {
  const u = upiUri(SETTINGS.upiVpa, SETTINGS.upiPayeeName, 59800, "Order #2001")
  const q = new URLSearchParams(u.split("?")[1])
  assert.ok(u.startsWith("upi://pay?"))
  assert.equal(q.get("pa"), "pranajiva.test@okexample")
  assert.equal(q.get("pn"), "PranaJiva Test Payee")
  assert.equal(q.get("am"), "598.00")
  assert.equal(q.get("cu"), "INR")
  assert.equal(q.get("tn"), "PranaJiva Order #2001")
})

test("Provider QR link: keeps merchant code and QR ref, sets exact amount and order note", () => {
  const link = "upi://pay?cu=INR&mc=5977&mode=19&pa=shop123.rzp@rxairtel&tn=Payment%20To%20Shop&tr=REF123"
  assert.ok(validVpa(link))
  const q = new URLSearchParams(upiUri(link, "Shop Pvt Ltd", 59800, "Order #2001").split("?")[1])
  assert.equal(q.get("pa"), "shop123.rzp@rxairtel")
  assert.equal(q.get("mc"), "5977")
  assert.equal(q.get("tr"), "REF123")
  assert.equal(q.get("am"), "598.00")
  assert.equal(q.get("tn"), "PranaJiva Order #2001")
  assert.equal(q.getAll("cu").length, 1)
  assert.equal(buildKit(order(), { ...SETTINGS, upiVpa: link }, [], NOW).payment?.vpa, "shop123.rzp@rxairtel")
})

test("VPA validation", () => {
  assert.ok(validVpa("name.1@okhdfcbank"))
  assert.ok(!validVpa("name"))
  assert.ok(!validVpa("name@1bank"))
})

test("COD order: payment block with QR; paid order and free sample: no payment block", () => {
  const cod = buildKit(order(), SETTINGS, [], NOW)
  assert.equal(cod.payment?.amountLabel, "₹598")
  assert.ok(cod.payment?.uri?.includes("am=598.00"))
  assert.deepEqual(cod.problems, [])

  assert.equal(buildKit(order({ dueInPaise: 0 }), SETTINGS, [], NOW).payment, null)
  assert.equal(buildKit(order({ kind: "sample", ref: "S-ABCD1234", refLabel: "Sample S-ABCD1234", dueInPaise: 0 }), SETTINGS, [], NOW).payment, null)
})

test("missing payee is flagged and the QR omitted; missing return address is flagged", () => {
  const k = buildKit(order(), EMPTY_SETTINGS, [], NOW)
  assert.equal(k.payment?.uri, null)
  assert.ok(k.problems.some((p) => p.startsWith("UPI payee is not set")))
  assert.ok(k.problems.some((p) => p.startsWith("Return address is not set")))
  // no money due → no payee problem
  assert.ok(!buildKit(order({ dueInPaise: 0 }), EMPTY_SETTINGS, [], NOW).problems.some((p) => p.includes("UPI")))
})

test("address problems name exactly what is missing", () => {
  assert.deepEqual(addressProblems(recipient), [])
  const p = addressProblems({ ...recipient, line1: "", pincode: "5600", phone: "" })
  assert.deepEqual(p, [
    "House / street line is missing.",
    "Pincode “5600” is not a 6-digit Indian pincode.",
    "Delivery contact number is missing.",
  ])
})

test("multi-product kit: right inserts, each once, in print order, personalised", () => {
  const inserts = [
    ins({ id: "offer", kind: "offer", title: "Winter offer", body: "Use code for {first_name}", position: 30 }),
    ins({ id: "ty", kind: "thank_you", title: "Thank you, {first_name}", body: "Order {order_ref}: {product_name}", position: 10 }),
    // matches both products in the parcel → still once, names both
    ins({ id: "both", title: "Using {product_name}", productHandles: ["herbal-hair-cleanse-powder", "herbal-body-ubtan"], position: 20 }),
    ins({ id: "hair", title: "Hair card", body: "{product_name}", productHandles: ["herbal-hair-cleanse-powder"], position: 21 }),
    ins({ id: "beet", title: "Beetroot card", productHandles: ["beetroot-face-pack"], position: 22 }),
    ins({ id: "off", title: "Inactive", active: false }),
    ins({ id: "expired", kind: "offer", title: "Diwali offer", endsOn: "2026-12-08" }),
    ins({ id: "today", kind: "offer", title: "Ends today", endsOn: "2026-12-09", position: 40 }),
    ins({ id: "samples", title: "Samples only", audience: "samples" }),
  ]
  const pages = selectInserts(inserts, order(), "2026-12-09")
  assert.deepEqual(
    pages.map((p) => p.title),
    ["Thank you, Asha", "Using Herbal Hair Cleanse Powder and Herbal Body Ubtan", "Hair card", "Winter offer", "Ends today"]
  )
  assert.equal(pages[0].body, "Order #2001: Herbal Hair Cleanse Powder and Herbal Body Ubtan")
  assert.equal(pages[2].body, "Herbal Hair Cleanse Powder")
})

test("sample kit gets sample/all inserts only", () => {
  const sample = order({ kind: "sample", ref: "S-1", refLabel: "Sample S-1", dueInPaise: 0 })
  const pages = selectInserts([ins({ title: "A", audience: "orders" }), ins({ title: "B", audience: "samples" }), ins({ title: "C" })], sample, "2026-12-09")
  assert.deepEqual(pages.map((p) => p.title), ["B", "C"])
})

test("blocked record prints no inserts", () => {
  assert.equal(buildKit(order({ blocked: "cancelled" }), SETTINGS, [ins({})], NOW).inserts.length, 0)
})

test("fields: unknown ones are reported, known ones filled", () => {
  assert.deepEqual(unknownFields("Hi {first_name}, {name} {order_ref} {x}"), ["name", "x"])
  assert.equal(personalise("{ first_name }/{order_ref}", { first_name: "A", order_ref: "#1", product_name: "P" }), "A/#1")
})

test("greeting: no usable first name gives plain \"Thank you\" and never prints a phone number", () => {
  assert.equal(firstName("Asha Example"), "Asha")
  for (const bad of ["", "   ", "9876543210", "+91 98765 43210", "Customer", "there", "test user"]) {
    assert.equal(firstName(bad), "", `"${bad}" is not a first name`)
  }
  const v = (first_name: string) => ({ first_name, order_ref: "S-1A2B3C4D", product_name: "Herbal Body Ubtan" })
  assert.equal(personalise("Thank you, {first_name}", v("")), "Thank you")
  assert.equal(personalise("Thank you, {first_name}!", v("")), "Thank you!")
  assert.equal(personalise("Hi {first_name}, here is {product_name}", v("")), "Hi, here is Herbal Body Ubtan")
  assert.equal(personalise("Thank you, {first_name}", v("Asha")), "Thank you, Asha")

  const phoneNamed = order({ recipient: { ...recipient, name: "9876543210" }, dueInPaise: 0 })
  const kit = buildKit(phoneNamed, SETTINGS, [ins({ id: "ty", kind: "thank_you", title: "Thank you, {first_name}", body: "{first_name}, enjoy {product_name}." })], NOW)
  assert.equal(kit.inserts[0].title, "Thank you")
  assert.ok(!kit.inserts.some((p) => /\d{10}/.test(p.title + p.body)), "no phone number in any insert")
})

test("₹0 campaign sample: no payment block; full-size link carries only the campaign reference", () => {
  const sample = order({
    kind: "sample",
    ref: "S-1A2B3C4D",
    refLabel: "Sample S-1A2B3C4D",
    dueInPaise: 0,
    items: [{ title: "Herbal Body Ubtan — free sample", qty: 1, handle: "herbal-body-ubtan", productTitle: "Herbal Body Ubtan" }],
    fullSize: {
      url: "https://pranajiva.in/shop/herbal-body-ubtan?utm_source=sample&utm_medium=print_kit&utm_campaign=pilot",
      productName: "Herbal Body Ubtan",
      campaignRef: "pilot",
    },
  })
  const kit = buildKit(sample, SETTINGS, [ins({ id: "ty", kind: "thank_you", title: "Thank you, {first_name}", audience: "all" })], NOW)
  assert.equal(kit.payment, null)
  assert.equal(kit.inserts.length, 1)
  const url = new URL(sample.fullSize!.url)
  assert.deepEqual([...url.searchParams.keys()].sort(), ["utm_campaign", "utm_medium", "utm_source"])
  assert.ok(!/asha|example|9000000002|1A2B3C4D/i.test(sample.fullSize!.url))
})

test("Guide cards: own product, hamper contents matched by name, gaps flagged, no personal data in link", () => {
  const cat = [
    { handle: "herbal-body-ubtan", title: "PranaJiva Herbal Body Ubtan", metadata: { brand: "pranajiva",
      directions: "Take some powder in a bowl. Add rose water to make a smooth paste. Rinse thoroughly with water.",
      safety: "For external use only.", patch_test: "Patch test before first use.", storage: "Keep dry.",
      ritual_usage: { frequency: "2-3 times per week", time: "before bathing" } } },
    { handle: "neem-powder", title: "PranaJiva Neem Powder", metadata: { brand: "pranajiva" } },
    { handle: "gift-hamper-x", title: "PranaJiva Gift Hamper X", metadata: { brand: "pranajiva",
      contents: ["Herbal Body Ubtan — 100 g glass jar", "Wooden Comb — one"] } },
  ]
  const own = buildGuides([{ handle: "herbal-body-ubtan" }, { handle: "herbal-body-ubtan" }], cat, "order")
  assert.equal(own.guides.length, 1)
  const g = own.guides[0]
  assert.equal(g.name, "Herbal Body Ubtan")
  assert.equal(g.steps.length, 3)
  assert.equal(g.when, "2-3 times per week · before bathing")
  assert.deepEqual(g.cautions, ["Patch test before first use.", "For external use only."])
  assert.equal(g.url, "https://pranajiva.in/shop/herbal-body-ubtan?utm_source=print_kit&utm_medium=product_guide&utm_campaign=order")

  const hamper = buildGuides([{ handle: "gift-hamper-x" }], cat, "order")
  assert.equal(hamper.guides.length, 1)
  assert.equal(hamper.guides[0].insideOf, "Gift Hamper X")
  assert.deepEqual(hamper.gaps, [])

  const gap = buildGuides([{ handle: "neem-powder" }, { handle: null }], cat, "order")
  assert.equal(gap.guides.length, 0)
  assert.deepEqual(gap.gaps, ["Neem Powder"])
  assert.ok(buildKit({ ...order(), guideGaps: gap.gaps }, SETTINGS, [], NOW).problems.some((p) => p.includes("Neem Powder")))
})

test("with a parcel token the QR goes through the counted link; without one it is the plain tagged page", () => {
  const cat = [{ handle: "herbal-body-ubtan", title: "PranaJiva Herbal Body Ubtan", metadata: { directions: "Mix a spoon with water. Apply and rinse after five minutes." } }]
  const withToken = buildGuides([{ handle: "herbal-body-ubtan" }], cat, "sample", "pilot", "0123456789abcdef")
  assert.equal(withToken.guides[0].url, "https://pranajiva.in/k/0123456789abcdef/herbal-body-ubtan")
  const odd = buildGuides([{ handle: "herbal-body-ubtan" }], cat, "sample", "pilot", "not-a-token")
  assert.equal(odd.guides[0].url, "https://pranajiva.in/shop/herbal-body-ubtan?utm_source=print_kit&utm_medium=product_guide&utm_campaign=pilot")
})
