/** Shapes returned by the backend's GA4 and Business Impact actions (Sprint 6A–6C). Types only. */

export type Ga4State = "not_configured" | "not_verified" | "no_access" | "off" | "failing" | "awaiting_first_import" | "ready"

export interface Ga4Check {
  key: string
  ok: boolean | null
  detail: string
}

export interface Ga4Audit {
  id: string
  propertyId: string | null
  status: "verified" | "warnings" | "failed"
  result: { checks?: Ga4Check[]; property?: { displayName: string | null; timeZone: string | null; currency: string | null } } & Record<string, unknown>
  by: string | null
  at: string
}

export interface Ga4StatusView {
  settings: { propertyId: string | null; streamId: string | null; measurementId: string | null; enabled: boolean; timeZone: string | null; currency: string | null; verifiedAt: string | null }
  status: {
    state: Ga4State
    lastRun: { status: string; trigger: string; error: string | null; at: string } | null
    lastSuccess: string | null
    latestFinalDate: string | null
    lagDays: number | null
  }
  audit: Ga4Audit | null
  reports: Array<{ key: string; columns: string; note: string }>
}

export interface Window {
  days: number
  from: string
  to: string
  prevFrom: string
  prevTo: string
}

export interface Coverage {
  daysWithData: number
  daysExpected: number
  complete: boolean
  otherRowLoss: boolean
  thresholded: boolean
  sampled: boolean
}

export interface Sums {
  sessions: number
  engagedSessions: number
  keyEvents: number
  ecommercePurchases: number
  purchaseRevenue: number
  engagementRate: number | null
}

export interface AcquisitionView {
  version: string
  aiSourcesVersion?: string
  window: Window | null
  note?: string
  coverage?: Coverage
  previousCoverage?: Coverage
  /** First day GA4 has data; earlier days were not tracked (never zero). */
  trackingSince?: string
  /** null when GA4 was not collecting in the previous period. */
  site?: { current: Sums; previous: Sums | null }
  users?: { totalUsers: number; activeUsers: number; from: string; to: string } | null
  channels?: Array<{ name: string; ai: boolean; current: Sums; previous: Sums | null }>
  ai?: {
    label: string
    native: Sums | null
    observed: boolean
    sources: Array<Sums & { provider: string | null; source: string; medium: string }>
    elsewhere: Array<Sums & { provider: string; channel: string; source: string }>
  }
  sources?: Array<Sums & { channel: string; source: string; medium: string }>
  landingPages?: Array<{ path: string; inInventory: boolean; current: Sums; aiSessions: number; links: LandingLinks | null }>
  /** Days after the last final day, labelled provisional, never added to the period. */
  provisional?: { from: string; to: string; site: Sums; ai: { sessions: number; sources: Array<{ provider: string | null; source: string; medium: string; sessions: number }> } } | null
  notes?: string[]
}

export interface LandingLinks {
  seoPage: { url: string; status: number | null; inSitemap: boolean } | null
  opportunities: Array<{ id: string; title: string; status: string }>
  improvements: Array<{ id: string; number: number; title: string; status: string }>
  citations: number
}

export interface ConversionsView {
  window: Window | null
  note?: string
  coverage?: Coverage
  trackingSince?: string
  stages?: Array<{ key: string; label: string; events: Array<{ event: string; current: number; previous: number | null }> }>
  countRatios?: Array<{ of: string; to: string; value: number | null }>
  lead?: { state: "instrumented" | "not_instrumented"; current: number | null; previous: number | null }
  measured?: { purchases: number; revenue: number; keyEvents: number }
  notes?: string[]
}

export interface Tally {
  orders: number
  valueInr: number
}

export interface OrdersView {
  from: string
  to: string
  timeZone: string
  placed: Tally
  cancelled: Tally
  delivered: Tally
  paid: Tally
  refunded: Tally
  collected: Tally
  cod: Tally
  prepaid: Tally
  excludedTests: number
  definitions: Record<string, string>
}

export interface ReconciliationView {
  window: Window | null
  note?: string
  /** The comparison starts when GA4 began collecting (or the window start, whichever is later). */
  comparedFrom?: string
  ga4?: { purchases: number; revenueInr: number; currency: string | null } | null
  ops?: OrdersView
  /** OPS orders in the window placed before GA4 began collecting: listed apart, never a GA4 gap. */
  opsBeforeTracking?: OrdersView | null
  difference?: { orders: number; valueInr: number } | null
  notes?: string[]
}

export interface Exclusion {
  id: string
  orderId: string
  displayId: number
  reason: string
  excludedBy: string
  excludedAt: string
  restoredBy: string | null
  restoredAt: string | null
  restoreNote: string | null
  order: { status: string; method: string; payablePaise: number; placedAt: string } | null
}

/** Sprint 8 Phase E — OPS orders by source (backend services/orders/attribution.ts attributionView). */
export interface AttributionMoney {
  orders: number
  placedPaise: number
  collectedPaise: number
  refundedPaise: number
  netPaise: number
  unknownCollection: number
}
export interface AttributionView {
  rulesVersion: string
  window: { from: string; to: string; timeZone: string }
  /** Set when the view is narrowed to one product (Phase F); values stay whole-order. */
  scope?: { variantIds: string[]; note: string } | null
  total: AttributionMoney
  cancelledOrders: number
  excludedTests: number
  bySource: Array<{ cls: string; label: string; provider: string | null } & AttributionMoney>
  assists: Array<{ cls: string; label: string; provider: string | null; orders: number; placedPaise: number }>
  coverage: { captured: number; noConsent: number; consentNoSource: number; noRecord: number; reconstructed: number; captureSince: string | null }
  definitions: Record<string, string>
}
