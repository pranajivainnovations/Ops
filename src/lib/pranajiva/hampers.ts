/**
 * PranaJiva gift hampers — what is inside each one, and when its saving may be shown (Phase 2B,
 * approved 17 Dec 2026). Storage is hampers-data.ts; tables pranajiva.hamper_items / _controls /
 * _changes (backend migration 1733300000000).
 *
 * A product line points at a real pack (variant), so its price is always the catalogue's — nobody
 * types a price here. An accessory (a jute bag, a wooden comb) is listed but never priced, because
 * it is not sold on its own.
 *
 * `savingsFor` is the same rule pranajiva.in uses (Backend src/services/pranajiva/hampers.ts). It is
 * repeated here only so this screen can show the saving before a change is saved; the site never
 * reads this copy. Change both together.
 *
 * Pure: no imports, so node --test can load it directly.
 */

export const MAX_LINES = 12
export const MAX_QUANTITY = 99

export interface LineInput {
  kind: "variant" | "accessory"
  variantId: string | null
  label: string
  quantity: number
}

export interface PackOption {
  variantId: string
  productTitle: string
  variantTitle: string
  /** INR price in paise, or null when the pack has none. */
  unitPaise: number | null
  published: boolean
  /** False when the pack is sold out; a saving is never claimed against something you cannot buy. */
  inStock?: boolean
}

export interface PricedLine {
  kind: "variant" | "accessory"
  quantity: number
  unitPaise: number | null
  available: boolean
}

export interface Savings {
  separatePaise: number
  savePaise: number
  percent: number
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")

/** Submitted lines → clean lines. Blank rows are dropped; never throws. */
export function normaliseLines(raw: unknown): LineInput[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((r): LineInput => {
      const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>
      const kind = o.kind === "variant" ? "variant" : "accessory"
      const q = Math.round(Number(o.quantity))
      return {
        kind,
        variantId: kind === "variant" ? str(o.variantId, 255) || null : null,
        label: str(o.label, 200),
        quantity: Number.isFinite(q) ? Math.min(MAX_QUANTITY, Math.max(1, q)) : 1,
      }
    })
    .filter((l) => (l.kind === "variant" ? l.variantId : l.label))
    .slice(0, MAX_LINES)
}

/** What is wrong with a set of lines. Any message blocks saving. */
export function checkLines(lines: LineInput[], packs: PackOption[]): string[] {
  const problems: string[] = []
  const byId = new Map(packs.map((p) => [p.variantId, p]))
  if (lines.length === 0) problems.push("A hamper needs at least one line.")
  const seen = new Set<string>()
  lines.forEach((l, i) => {
    if (l.kind === "variant") {
      if (!l.variantId || !byId.has(l.variantId)) problems.push(`Line ${i + 1}: choose a pack from the catalogue.`)
      else if (seen.has(l.variantId)) problems.push(`Line ${i + 1}: this pack is already listed — raise its quantity instead.`)
      if (l.variantId) seen.add(l.variantId)
    } else if (!l.label) {
      problems.push(`Line ${i + 1}: describe the item.`)
    }
  })
  return problems
}

/** Lines priced from the catalogue, in the shape savingsFor takes. */
export function priceLines(lines: LineInput[], packs: PackOption[]): PricedLine[] {
  const byId = new Map(packs.map((p) => [p.variantId, p]))
  return lines.map((l) => {
    if (l.kind === "accessory") return { kind: "accessory", quantity: l.quantity, unitPaise: null, available: true }
    const p = l.variantId ? byId.get(l.variantId) : undefined
    return { kind: "variant", quantity: l.quantity, unitPaise: p?.unitPaise ?? null, available: Boolean(p?.published) && p?.inStock !== false }
  })
}

/**
 * The saving is shown only when: someone switched it on; there is at least one product line; every
 * product line is published, in stock and priced; the hamper has a price below the separate total.
 * Accessories never count. Mirrors the backend rule exactly.
 */
export function savingsFor(showSavings: boolean, pricePaise: number | null, lines: PricedLine[]): Savings | null {
  if (!showSavings || pricePaise === null) return null
  const priced = lines.filter((l) => l.kind === "variant")
  if (priced.length === 0 || priced.some((l) => l.unitPaise === null || !l.available)) return null
  const separatePaise = priced.reduce((n, l) => n + (l.unitPaise as number) * l.quantity, 0)
  const savePaise = separatePaise - pricePaise
  if (savePaise <= 0) return null
  return { separatePaise, savePaise, percent: Math.round((savePaise / separatePaise) * 100) }
}

/** Why the saving would not show, in words, for the screen. Null when it would show. */
export function whyNoSavings(pricePaise: number | null, lines: PricedLine[]): string | null {
  if (pricePaise === null) return "The hamper has no price in the catalogue."
  const priced = lines.filter((l) => l.kind === "variant")
  if (priced.length === 0) return "There are no product lines, only accessories."
  if (priced.some((l) => !l.available)) return "A product line is not published on the site, or is sold out."
  if (priced.some((l) => l.unitPaise === null)) return "A product line has no price."
  const total = priced.reduce((n, l) => n + (l.unitPaise as number) * l.quantity, 0)
  if (total <= pricePaise) return "Bought separately, the products cost no more than the hamper."
  return null
}

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
