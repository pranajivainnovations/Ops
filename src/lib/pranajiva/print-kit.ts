/**
 * PranaJiva Print Kit — the rules, with no database and no React.
 *
 * Everything that decides what goes on paper lives here so it can be tested on its own:
 * which inserts apply, how they are personalised, what is still owed, the UPI link the QR encodes,
 * and what is missing from an address. The loader (print-kit-data.ts) fills these types from the
 * database; the print page draws the result. Nothing in this file writes anything.
 *
 * ── Printing never moves money or status ──────────────────────────────────────────────────────
 * The kit is a read. Opening it, printing it, reprinting it or scanning its QR changes no order,
 * sample, payment or event. Receipt of a UPI payment is confirmed by a person, through the existing
 * process. That is also why a reprint after payment simply shows the new balance: the amount is
 * computed from the order's current state every time the page is opened.
 *
 * Deliberately import-free (no "@/..." aliases), so `node --test` can load it directly.
 */

export type InsertKind = "thank_you" | "usage" | "offer"
export type InsertAudience = "all" | "orders" | "samples"

export const INSERT_KINDS: Record<InsertKind, string> = {
  thank_you: "Thank-you note",
  usage: "Product usage card",
  offer: "Offer or campaign card",
}

export const INSERT_AUDIENCES: Record<InsertAudience, string> = {
  all: "Orders and samples",
  orders: "Orders only",
  samples: "Samples only",
}

/** The only personalisation fields. Anything else in braces is refused when an insert is saved. */
export const FIELDS = {
  first_name: "Customer's first name",
  order_ref: "Order or sample reference, e.g. #1094",
  product_name: "Product name(s) the card applies to",
} as const
export type FieldName = keyof typeof FIELDS

export interface KitSettings {
  returnName: string
  returnLine1: string
  returnLine2: string
  returnCity: string
  returnState: string
  returnPincode: string
  returnPhone: string
  upiVpa: string
  upiPayeeName: string
}

export const EMPTY_SETTINGS: KitSettings = {
  returnName: "",
  returnLine1: "",
  returnLine2: "",
  returnCity: "",
  returnState: "",
  returnPincode: "",
  returnPhone: "",
  upiVpa: "",
  upiPayeeName: "",
}

export interface KitInsert {
  id: string
  kind: InsertKind
  title: string
  body: string
  audience: InsertAudience
  /** Empty = applies to everything. */
  productHandles: string[]
  active: boolean
  position: number
  /** YYYY-MM-DD, last day it is included (IST). Null = no end. */
  endsOn: string | null
}

export interface KitRecipient {
  name: string
  line1: string
  line2: string
  landmark: string
  city: string
  state: string
  pincode: string
  phone: string
}

export interface KitItem {
  title: string
  qty: number
  /** Catalogue handle, when the item could be traced to a product. */
  handle: string | null
  /** Catalogue product title, used for {product_name}. */
  productTitle: string | null
}

export interface KitRecord {
  kind: "order" | "sample"
  /** "#1094" or "S-1A2B3C4D" — printed, and used for {order_ref}. */
  ref: string
  /** "Order #1094" / "Sample S-1A2B3C4D". */
  refLabel: string
  /** Shown on the packing slip, already formatted. */
  dateLabel: string
  recipient: KitRecipient
  items: KitItem[]
  dueInPaise: number
  /** Set when there is nothing to pack (cancelled order, sample not approved). */
  blocked: string | null
  /**
   * Campaign samples only: where to buy the full size. The link carries the campaign's reference
   * and nothing about the person, so a scan can be attributed to the campaign but never to them.
   */
  fullSize?: { url: string; productName: string; campaignRef: string } | null
  /** One "how to use" card per product in the parcel, hamper contents included. */
  guides?: ProductGuide[]
  /** Products in the parcel whose catalogue entry has no directions — flagged, never printed. */
  guideGaps?: string[]
}

/** A product's own catalogue facts, as the storefront's product page shows them. */
export interface ProductGuide {
  handle: string
  name: string
  /** Set when the product came inside a hamper: "Inside your Tulsi Utsav hamper". */
  insideOf: string | null
  steps: string[]
  /** "2-3 times per week · before bathing" */
  when: string
  cautions: string[]
  storage: string
  /** Product page (or the parcel's QR link), tagged with the kit kind and a random parcel token only — nothing about the customer or order. */
  url: string
}

/** A catalogue product, as the kit reads it. */
export interface CatalogueProduct {
  handle: string
  title: string
  metadata: Record<string, unknown> | null
}

const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "")

/**
 * Directions are stored as one paragraph; the sentences are the steps. Same rule as the storefront's
 * ProductDetails (a separate app, so the few lines are repeated rather than shared).
 */
export function guideSteps(v: unknown): string[] {
  const text = txt(v)
  if (!text) return []
  return text
    .split(/(?<=\.)\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12)
}

/**
 * The QR link on a product guide. With the parcel's token (Dec 2026) it is pranajiva.in/k/<token>/<product>:
 * the site counts the scan without cookies and forwards to this same product page with these same UTM
 * tags plus utm_content=<token>. The token is random and says nothing about the person. Without a token
 * (older parcels, or before the database change) the link is the plain tagged product page, as before.
 */
export const QR_TOKEN = /^[0-9a-f]{16}$/

export function productPageUrl(handle: string, medium: "order" | "sample", campaign?: string, token?: string | null): string {
  if (token && QR_TOKEN.test(token)) return `https://pranajiva.in/k/${token}/${encodeURIComponent(handle)}`
  const q = new URLSearchParams({ utm_source: "print_kit", utm_medium: "product_guide", utm_campaign: campaign || medium })
  return `https://pranajiva.in/shop/${encodeURIComponent(handle)}?${q.toString()}`
}

const nameKey = (s: string) => s.toLowerCase().replace(/^\s*prana\s?jiva\s+/, "").replace(/[^a-z0-9]+/g, " ").trim()

/**
 * The guide cards for a parcel. A product with directions gets its own card; a hamper gets a card
 * for every catalogue product its `contents` list names ("Herbal Body Ubtan — 100 g glass jar"
 * matches the product titled "PranaJiva Herbal Body Ubtan"). Each product appears once, however
 * many times it is in the parcel.
 */
export function buildGuides(
  items: { handle: string | null }[],
  catalogue: CatalogueProduct[],
  kind: "order" | "sample",
  campaign?: string,
  token?: string | null
): { guides: ProductGuide[]; gaps: string[] } {
  const byHandle = new Map(catalogue.map((p) => [p.handle, p]))
  const byName = new Map(catalogue.map((p) => [nameKey(p.title), p]))
  const guides: ProductGuide[] = []
  const gaps: string[] = []
  const seen = new Set<string>()

  const add = (p: CatalogueProduct, insideOf: string | null) => {
    if (seen.has(p.handle)) return
    seen.add(p.handle)
    const m = p.metadata ?? {}
    const steps = guideSteps(m.directions)
    const name = p.title.replace(/^\s*prana\s?jiva\s+/i, "").trim() || p.title
    if (!steps.length) {
      gaps.push(name)
      return
    }
    const ritual = (m.ritual_usage ?? {}) as Record<string, unknown>
    guides.push({
      handle: p.handle,
      name,
      insideOf,
      steps,
      when: [txt(ritual.frequency), txt(ritual.time)].filter(Boolean).join(" · "),
      cautions: [txt(m.allergen), txt(m.patch_test), txt(m.safety)].filter(Boolean),
      storage: txt(m.storage),
      url: productPageUrl(p.handle, kind, campaign, token),
    })
  }

  for (const it of items) {
    const p = it.handle ? byHandle.get(it.handle) : undefined
    if (!p) continue
    const contents = Array.isArray(p.metadata?.contents) ? (p.metadata!.contents as unknown[]) : null
    if (contents && !txt(p.metadata?.directions)) {
      const hamper = p.title.replace(/^\s*prana\s?jiva\s+/i, "").trim()
      for (const line of contents) {
        const inner = byName.get(nameKey(txt(line).split(/\s+[—–-]\s+/)[0] ?? ""))
        if (inner && inner.handle !== p.handle) add(inner, hamper)
      }
      continue
    }
    add(p, null)
  }
  return { guides, gaps }
}

export interface KitPayment {
  amountPaise: number
  amountLabel: string
  payeeName: string
  vpa: string
  /** Null when the payee is not configured; the preview flags it. */
  uri: string | null
  refLabel: string
}

export interface KitPage {
  kind: InsertKind
  title: string
  body: string
  /** Why it is here, for the preview's page list (never printed). */
  why: string
}

export interface Kit {
  record: KitRecord
  settings: KitSettings
  payment: KitPayment | null
  inserts: KitPage[]
  /** Shown before printing, never printed. */
  problems: string[]
}

// ── Money ─────────────────────────────────────────────────────────────────────────────────────

/**
 * What the customer still owes, from the order's current state.
 *
 * Paid or refunded owes nothing; a cancelled order is not packed. Everything else — cash on
 * delivery, or an online order whose payment never completed — owes its payable amount. There is no
 * part-payment in this pipeline, so the balance is all or nothing.
 */
export function outstandingPaise(o: { status: string; paymentStatus: string; payablePaise: number }): number {
  if (o.status === "cancelled") return 0
  if (o.paymentStatus === "paid" || o.paymentStatus === "refunded") return 0
  return Math.max(0, Math.round(o.payablePaise || 0))
}

export const inr = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`

/**
 * The UPI setting is either a plain UPI ID (name@bank) or the full `upi://pay?…` link read from a
 * payment provider's static QR (Razorpay's, for instance). The link form matters for merchant IDs:
 * it carries the merchant code (`mc`) and the provider's QR reference (`tr`) that route the money
 * to the right QR and stop payment apps treating the payee as an unverified person.
 */
export function parseUpiSetting(value: string): { vpa: string; extras: [string, string][] } {
  const v = (value || "").trim()
  if (!/^upi:\/\/pay\?/i.test(v)) return { vpa: v, extras: [] }
  const q = new URLSearchParams(v.slice(v.indexOf("?") + 1))
  const extras: [string, string][] = []
  /* Everything the provider set, except what each kit fills in for itself. */
  for (const [k, val] of q) if (!["pa", "pn", "am", "cu", "tn"].includes(k)) extras.push([k, val])
  return { vpa: q.get("pa") ?? "", extras }
}

/** A UPI ID as NPCI shapes them: handle@psp — or a upi:// link whose payee is one. */
export function validVpa(value: string): boolean {
  const { vpa } = parseUpiSetting(value)
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/.test(vpa)
}

/**
 * The deep link the QR encodes. A payment app opens with the payee, the exact amount (two decimals,
 * INR) and the note prefilled. `tn` carries the reference so the receipt shows which order it was.
 * For a plain UPI ID `tr` is left out, because many personal UPI IDs reject merchant transaction
 * refs; when the setting is a provider's link, its own `tr`/`mc` are kept exactly as issued.
 */
export function upiUri(setting: string, payeeName: string, paise: number, refLabel: string): string {
  const { vpa, extras } = parseUpiSetting(setting)
  const q: [string, string][] = [
    ["pa", vpa],
    ["pn", payeeName.trim()],
    ...extras,
    ["am", (paise / 100).toFixed(2)],
    ["cu", "INR"],
    ["tn", `PranaJiva ${refLabel}`.slice(0, 80)],
  ]
  /* "@" left readable: some older UPI apps do not decode %40 in the payee address. */
  return "upi://pay?" + q.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%40/g, "@")}`).join("&")
}

// ── Addresses ─────────────────────────────────────────────────────────────────────────────────

/** Ten digits, with +91 / 0 / spaces removed; null if it isn't a usable Indian mobile. */
export function mobile10(phone: string): string | null {
  const d = (phone || "").replace(/\D/g, "")
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d
  return /^[6-9]\d{9}$/.test(ten) ? ten : null
}

/** Each missing or unusable part of the delivery address, in words an operator can act on. */
export function addressProblems(r: KitRecipient): string[] {
  const out: string[] = []
  if (!r.name.trim()) out.push("Recipient name is missing.")
  if (!r.line1.trim()) out.push("House / street line is missing.")
  if (!r.city.trim()) out.push("City is missing.")
  if (!r.state.trim()) out.push("State is missing.")
  if (!r.pincode.trim()) out.push("Pincode is missing.")
  else if (!/^[1-9]\d{5}$/.test(r.pincode.trim())) out.push(`Pincode “${r.pincode.trim()}” is not a 6-digit Indian pincode.`)
  if (!r.phone.trim()) out.push("Delivery contact number is missing.")
  else if (!mobile10(r.phone)) out.push(`Delivery contact “${r.phone.trim()}” is not a 10-digit mobile number.`)
  return out
}

export function returnAddressMissing(s: KitSettings): string[] {
  const parts: [string, string][] = [
    ["name", s.returnName],
    ["street line", s.returnLine1],
    ["city", s.returnCity],
    ["state", s.returnState],
    ["pincode", s.returnPincode],
    ["phone", s.returnPhone],
  ]
  return parts.filter(([, v]) => !v.trim()).map(([k]) => k)
}

// ── Inserts ───────────────────────────────────────────────────────────────────────────────────

/** Today's date in IST as YYYY-MM-DD. */
export function istDate(now: Date): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10)
}

/** Placeholders used in a text that are not one of FIELDS. */
export function unknownFields(text: string): string[] {
  const found = [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1].trim())
  return [...new Set(found.filter((f) => !(f in FIELDS)))]
}

export function joinNames(names: string[]): string {
  const u = [...new Set(names.filter(Boolean))]
  if (u.length <= 1) return u[0] ?? ""
  return `${u.slice(0, -1).join(", ")} and ${u[u.length - 1]}`
}

/**
 * A first name fit to print in a greeting, or "" when there is none.
 *
 * Names on older records can be a mobile number (the old sign-up flow stored the phone in the name)
 * or a placeholder. A greeting must never print a phone number, and "Thank you, there" reads as a
 * bug, so anything that is not a plausible name gives "" and the greeting falls back to plain
 * "Thank you" (see personalise).
 */
export function firstName(full: string): string {
  const first = (full ?? "").trim().split(/\s+/)[0] ?? ""
  if (!first || /\d/.test(first)) return ""
  if (!/^\p{L}[\p{L}\p{M}.'’-]*$/u.test(first)) return ""
  if (/^(customer|guest|user|test|na|n\/a|none|null|undefined|there)$/i.test(first)) return ""
  return first
}

/**
 * Fills the known fields. An empty {first_name} takes its leading comma with it, so
 * "Thank you, {first_name}" becomes "Thank you" and "Hi {first_name}, here is…" becomes "Hi, here is…".
 */
export function personalise(text: string, values: Record<FieldName, string>): string {
  let out = text
  if (!values.first_name) {
    out = out
      .replace(/[ \t]*,?[ \t]*\{\s*first_name\s*\}/g, "")
      .replace(/[ \t]+([,.!?;:])/g, "$1")
      .replace(/^([ \t]*),[ \t]*/gm, "$1")
  }
  return out.replace(/\{\s*(first_name|order_ref|product_name)\s*\}/g, (_, k: FieldName) => values[k])
}

/**
 * The inserts for one parcel, in print order.
 *
 * Each insert is considered once, so it appears at most once however many units or matching
 * products the parcel holds. An insert with no products applies to every parcel of its audience;
 * one with products applies when any of them is in the parcel, and its {product_name} names only
 * the matching ones. An insert whose end date has passed (IST) drops out of new kits.
 */
export function selectInserts(inserts: KitInsert[], record: KitRecord, today: string): KitPage[] {
  const inParcel = record.items.filter((i) => i.handle)
  const allNames = record.items.map((i) => i.productTitle || i.title)

  return inserts
    .filter((x) => x.active)
    .filter((x) => !x.endsOn || x.endsOn >= today)
    .filter((x) => x.audience === "all" || x.audience === (record.kind === "order" ? "orders" : "samples"))
    .map((x) => {
      const matched = x.productHandles.length
        ? inParcel.filter((i) => x.productHandles.includes(i.handle as string))
        : null
      return { x, matched }
    })
    .filter(({ matched }) => matched === null || matched.length > 0)
    .sort((a, b) => a.x.position - b.x.position || a.x.title.localeCompare(b.x.title))
    .map(({ x, matched }) => {
      const values: Record<FieldName, string> = {
        first_name: firstName(record.recipient.name),
        order_ref: record.ref,
        product_name: joinNames(matched ? matched.map((i) => i.productTitle || i.title) : allNames),
      }
      return {
        kind: x.kind,
        title: personalise(x.title, values),
        body: personalise(x.body, values),
        why:
          `${INSERT_KINDS[x.kind]}` +
          (matched ? ` — for ${joinNames(matched.map((i) => i.productTitle || i.title))}` : "") +
          (x.endsOn ? ` — until ${x.endsOn}` : ""),
      }
    })
}

// ── The kit ───────────────────────────────────────────────────────────────────────────────────

export function buildKit(record: KitRecord, settings: KitSettings, inserts: KitInsert[], now: Date): Kit {
  const problems: string[] = []
  const addr = addressProblems(record.recipient)
  if (addr.length) problems.push(...addr.map((p) => `Delivery address: ${p}`))

  const ret = returnAddressMissing(settings)
  if (ret.length === 6) problems.push("Return address is not set in OPS (Print kit settings). The label will print without one.")
  else if (ret.length) problems.push(`Return address is incomplete: ${ret.join(", ")} missing.`)

  for (const g of record.guideGaps ?? []) {
    problems.push(`${g} has no “how to use” directions in the catalogue, so it gets no guide card.`)
  }

  let payment: KitPayment | null = null
  if (record.dueInPaise > 0) {
    const payeeOk = validVpa(settings.upiVpa) && settings.upiPayeeName.trim().length > 0
    if (!payeeOk) {
      problems.push(
        !settings.upiVpa.trim()
          ? "UPI payee is not set in OPS (Print kit settings). The payment block will print without a QR."
          : !validVpa(settings.upiVpa)
            ? `UPI ID “${parseUpiSetting(settings.upiVpa).vpa || settings.upiVpa}” is not a valid UPI ID. The payment block will print without a QR.`
            : "UPI payee name is not set. The payment block will print without a QR."
      )
    }
    payment = {
      amountPaise: record.dueInPaise,
      amountLabel: inr(record.dueInPaise),
      payeeName: settings.upiPayeeName.trim(),
      vpa: parseUpiSetting(settings.upiVpa).vpa,
      uri: payeeOk ? upiUri(settings.upiVpa, settings.upiPayeeName, record.dueInPaise, record.refLabel) : null,
      refLabel: record.refLabel,
    }
  }

  return {
    record,
    settings,
    payment,
    inserts: record.blocked ? [] : selectInserts(inserts, record, istDate(now)),
    problems,
  }
}
