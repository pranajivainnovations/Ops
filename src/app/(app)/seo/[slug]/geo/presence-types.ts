/** Sprint 5B — the external presence register, as the backend returns it. Plain types. */

export interface Presence {
  id: string
  channel: string
  kind: string
  identityKey: string
  url: string | null
  host: string | null
  displayName: string
  sourceType: string
  affiliation: string
  disclosure: string
  linksToSite: string
  topics: string[]
  productIds: string[]
  metaAccountId: string | null
  status: string
  lookalike: boolean
  publishedOn: string | null
  firstObservedAt: string
  lastVerifiedAt: string | null
  note: string | null
  createdBy: string
  createdAt: string
}

export interface PresenceEntry extends Presence {
  bucket: string
  lastCheck: { access: string; checkedAt: string } | null
}

export interface PresenceView {
  entries: PresenceEntry[]
  connectable: Array<{ accountId: string; platform: string; name: string; identityKey: string; url: string | null }>
  checklist: Array<{ key: string; label: string; hint: string; recorded: number; verified: number; needsReview: number }>
  totals: { byBucket: Record<string, number>; byStatus: Record<string, number>; lookalikes: number }
  snapshot: { version: number; products: Array<{ key: string; label: string }> } | null
}

export interface Comparison {
  field: string
  observed: string
  approved: string | null
  factKey: string | null
  result: string
  note: string | null
}

export interface PresenceObservation {
  id: string
  kind: string
  checkedAt: string
  access: string | null
  evidenceUrl: string | null
  excerpt: string | null
  identity: Record<string, string>
  comparison: Array<Partial<Comparison>>
  factSnapshotVersion: number | null
  statusBefore: string | null
  statusAfter: string | null
  changes: Record<string, { from: unknown; to: unknown }> | null
  note: string | null
  by: string
  at: string
}

export interface PresenceDetail {
  presence: Presence
  comparison: Comparison[]
  observations: PresenceObservation[]
  aiCitations: Array<{ requestId: string; kind: string; promptKey: string; engine: string; window: string }>
}

export interface CsvPreview {
  digest: string
  rows: Array<{ line: number; action: "add" | "duplicate" | "error"; identityKey: string | null; displayName: string; channel: string | null; affiliation: string | null; status: string | null; message: string | null }>
  counts: { add: number; duplicate: number; error: number }
}
