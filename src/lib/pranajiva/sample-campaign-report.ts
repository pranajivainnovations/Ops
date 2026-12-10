/**
 * Controlled Free Samples — conversion and cost, as pure functions (no database), so the rules are
 * unit-tested rather than buried in SQL.
 *
 * ── Who counts as converted ────────────────────────────────────────────────────────────────────
 * A recipient is a verified mobile number. They are a NEW customer if they had no genuine paid
 * order before their first campaign request. A new customer converts when their FIRST genuine paid
 * order ever is placed after a sample was delivered to them and within that campaign's window
 * (default 30 days). Genuine paid means: PranaJiva, payment confirmed (payment_status 'paid'), not
 * cancelled, and not excluded as a test order in OPS — the loader applies those filters, so an
 * unpaid COD order, a cancelled one or an excluded test order never reaches this code.
 *
 * Recipients who had already bought before requesting are EXISTING customers. They are reported
 * separately (did they buy again within the window?) and never count towards acquisition cost.
 *
 * ── Overlapping campaigns: one conversion, one campaign ───────────────────────────────────────
 * One number can receive samples from several campaigns. Their first paid order is assigned to the
 * campaign whose sample was delivered MOST RECENTLY before that order, among deliveries whose
 * window still covered it. It is counted there and nowhere else, so totals across campaigns never
 * double-count a customer. If no delivery's window covers the first order, nobody gets it.
 */

export interface ReportRequest {
  id: string
  campaignId: string
  productHandle: string
  phone: string
  customerId: string | null
  createdAt: string
  dispatchedAt: string | null
  deliveredAt: string | null
  releasedAt: string | null
  windowDays: number
}

export interface ReportOrder {
  id: string
  createdAt: string
  customerId: string | null
  /** Ten-digit verified mobile of the ordering customer, if known. */
  phone: string | null
  handles: string[]
}

export interface ProductLine {
  productHandle: string
  accepted: number
  released: number
  dispatched: number
  delivered: number
  newRecipients: number
  existingRecipients: number
  convertedAny: number
  convertedSampled: number
  stillInWindow: number
  existingRepurchased: number
}

export interface CampaignReport {
  campaignId: string
  byProduct: ProductLine[]
  total: ProductLine
  /** Unique new paying customers attributed to this campaign. */
  newCustomers: number
}

const DAY = 86_400_000
const t = (s: string) => new Date(s).getTime()

const blank = (productHandle: string): ProductLine => ({
  productHandle,
  accepted: 0,
  released: 0,
  dispatched: 0,
  delivered: 0,
  newRecipients: 0,
  existingRecipients: 0,
  convertedAny: 0,
  convertedSampled: 0,
  stillInWindow: 0,
  existingRepurchased: 0,
})

/** The orders belonging to one recipient: same verified customer, or same verified mobile. */
function ordersFor(r: { phone: string; customerIds: Set<string> }, orders: ReportOrder[]): ReportOrder[] {
  return orders
    .filter((o) => (o.phone && o.phone === r.phone) || (o.customerId && r.customerIds.has(o.customerId)))
    .sort((a, b) => t(a.createdAt) - t(b.createdAt))
}

export function buildReports(requests: ReportRequest[], orders: ReportOrder[], now: Date): Map<string, CampaignReport> {
  const reports = new Map<string, CampaignReport>()
  const lineOf = (r: ReportRequest) => {
    let rep = reports.get(r.campaignId)
    if (!rep) {
      rep = { campaignId: r.campaignId, byProduct: [], total: blank("all"), newCustomers: 0 }
      reports.set(r.campaignId, rep)
    }
    let line = rep.byProduct.find((l) => l.productHandle === r.productHandle)
    if (!line) {
      line = blank(r.productHandle)
      rep.byProduct.push(line)
    }
    return { rep, line }
  }
  const bump = (r: ReportRequest, k: keyof Omit<ProductLine, "productHandle">) => {
    const { rep, line } = lineOf(r)
    line[k]++
    rep.total[k]++
  }

  for (const r of requests) {
    lineOf(r)
    bump(r, "accepted")
    if (r.releasedAt) bump(r, "released")
    if (r.dispatchedAt) bump(r, "dispatched")
    if (r.deliveredAt) bump(r, "delivered")
  }

  /* Per recipient (verified mobile), across every campaign. */
  const byPhone = new Map<string, ReportRequest[]>()
  for (const r of requests) byPhone.set(r.phone, [...(byPhone.get(r.phone) ?? []), r])

  for (const [phone, mine] of byPhone) {
    const customerIds = new Set(mine.map((r) => r.customerId).filter((x): x is string => Boolean(x)))
    const theirs = ordersFor({ phone, customerIds }, orders)
    const firstAsk = Math.min(...mine.map((r) => t(r.createdAt)))
    const existing = theirs.some((o) => t(o.createdAt) < firstAsk)
    const delivered = mine.filter((r) => r.deliveredAt)

    if (existing) {
      for (const r of delivered) {
        bump(r, "existingRecipients")
        const from = t(r.deliveredAt!)
        if (theirs.some((o) => t(o.createdAt) > from && t(o.createdAt) <= from + r.windowDays * DAY)) bump(r, "existingRepurchased")
      }
      continue
    }

    for (const r of delivered) bump(r, "newRecipients")
    const first = theirs[0]
    const winner = first
      ? delivered
          .filter((r) => t(first.createdAt) > t(r.deliveredAt!) && t(first.createdAt) <= t(r.deliveredAt!) + r.windowDays * DAY)
          .sort((a, b) => t(b.deliveredAt!) - t(a.deliveredAt!))[0]
      : undefined

    if (winner) {
      bump(winner, "convertedAny")
      if (first!.handles.includes(winner.productHandle)) bump(winner, "convertedSampled")
      reports.get(winner.campaignId)!.newCustomers++
    } else if (!first) {
      /* Not bought yet: still has time if any delivery's window is open. One per campaign line. */
      for (const r of delivered) {
        if (now.getTime() <= t(r.deliveredAt!) + r.windowDays * DAY) bump(r, "stillInWindow")
      }
    }
  }

  for (const rep of reports.values()) rep.byProduct.sort((a, b) => a.productHandle.localeCompare(b.productHandle))
  return reports
}

// ── Cost ─────────────────────────────────────────────────────────────────────────────────────

export interface CostInputs {
  samplePaise: number | null
  packagingPaise: number | null
  insertPaise: number | null
  postagePaise: number | null
}

export interface CostReport {
  /** Total spend so far, in paise, from the inputs that are set. */
  spendPaise: number
  /** Inputs not yet entered; when non-empty, the spend is incomplete. */
  missing: string[]
  /** Spend ÷ unique new paying customers; null when nobody has converted. */
  acquisitionPaise: number | null
}

/** Costs are per sample sent, so spend grows with posted samples (dispatched or delivered). */
export function campaignCost(c: CostInputs, dispatched: number, newCustomers: number): CostReport {
  const parts: Array<[string, number | null]> = [
    ["sample", c.samplePaise],
    ["packaging", c.packagingPaise],
    ["insert", c.insertPaise],
    ["postage", c.postagePaise],
  ]
  const missing = parts.filter(([, v]) => v === null).map(([k]) => k)
  const perSample = parts.reduce((n, [, v]) => n + (v ?? 0), 0)
  const spendPaise = perSample * dispatched
  return { spendPaise, missing, acquisitionPaise: newCustomers > 0 ? Math.round(spendPaise / newCustomers) : null }
}
