/** Sprint 5C–5E — content links, outside work and the External Authority report, as the backend returns them. Plain types. */

export interface AssetLink {
  id: string
  assetKind: "meta_media" | "cms" | "presence"
  assetKey: string
  assetLabel: string | null
  targetKind: "research" | "question" | "page" | "product"
  targetKey: string
  targetLabel: string | null
  note: string | null
  linkedBy: string
  linkedAt: string
}

export interface ContentAsset {
  kind: "meta_media" | "cms" | "presence"
  key: string
  platform: string
  format: string
  title: string
  url: string | null
  publishedAt: string | null
  script: string
  ownership: string
  stats: Array<{ key: string; label: string; value: number }>
  statsAt: string | null
  statsNote: string | null
  links: AssetLink[]
}

export interface DistributionData {
  version: string
  assets: ContentAsset[]
  questions: Array<{
    key: string
    text: string
    category: string
    branded: boolean
    coverage: string | null
    page: string | null
    counts: { articles: number; videos: number; posts: number; independent: number; other: number }
    assets: Array<{ kind: string; key: string; title: string; platform: string; format: string; ownership: string }>
  }>
  platforms: Array<{ platform: string; items: number; connected: boolean; statsAvailable: boolean; note: string }>
  followers: Array<{ platform: string; day: string; followers: number | null }>
  linkSuggestions: Array<{ assetKind: ContentAsset["kind"]; assetKey: string; assetTitle: string; promptKey: string; shared: string[] }>
  ideas: Array<{ promptKey: string; kind: "video_for_article" | "article_for_video" | "map_first"; title: string; actionType: "social" | "content"; plan: string }>
  unavailable: Array<{ source: string; reason: string }>
  totals: { assets: number; linked: number; links: number }
}

export interface ExternalProposal {
  key: string
  kind: "official_channels" | "marketplace" | "source" | "social" | "label_first" | "learn"
  title: string
  actionType: "external_authority" | "marketplace" | "social" | null
  creatable: boolean
  channel: string
  hosts: string[]
  promptKeys: string[]
  opportunityIds: string[]
  answers: { api: number; app: number }
  why: string
  signal: string
}

export interface ExternalStep {
  id: string
  step: "contacted" | "replied" | "agreed" | "declined" | "published" | "follow_up" | "note"
  at: string
  organisation: string | null
  evidenceUrl: string | null
  dueOn: string | null
  presence: { id: string; name: string | null; statusAtStep: string | null; status: string | null; lastVerifiedAt: string | null } | null
  note: string
  by: string
  recordedAt: string
}

export interface ExternalStepsData {
  steps: ExternalStep[]
  followUp: { dueOn: string | null; overdue: boolean } | null
  published: Array<{ at: string; presence: ExternalStep["presence"]; verified: boolean }>
}

export interface ExternalAuthority {
  version: string
  presence: Record<string, { total: number; byStatus: Record<string, number>; verifiedFreshness: Record<string, number> }>
  independentMentions: {
    verified: number
    sources: number
    linking: { yes: number; no: number; unknown: number }
    paidVerified: number
    undecidedExcluded: number
    recent: Array<{ id: string; name: string; url: string | null; firstObservedAt: string; publishedOn: string | null; linksToSite: string }>
  }
  sourceVisibility: {
    denominators: { api: { answers: number; citing: number }; app: { answers: number; citing: number } }
    runs: Array<{ label: string; window: string | null; mode: string }>
    entries: Array<{ id: string; name: string; bucket: string; host: string; apiCitedAnswers: number; appCitedAnswers: number; exactPageCitedAnswers: number; domainOnlyPages: number }>
    note: string
  }
  topics: { questions: number; withOwnContent: number; withVerifiedIndependentMention: number; nothingLinked: string[]; note: string }
  consistency: { entriesChecked: number; entriesNeverChecked: number; fields: Record<string, number>; factSnapshot: number | null }
  channels: Array<{
    platform: string
    postsLast7Days: number | null
    postsLast28Days: number | null
    viewsOfPostsLast28Days: number | null
    interactionsOfPostsLast28Days: number | null
    statsAsOf: string | null
    postsAsOf: string | null
    note: string
  }>
  interventions: {
    byStatus: Record<string, number>
    items: Array<{ id: string; number: number; title: string; actionType: string; status: string; snapshots: number }>
    published: { verified: number; awaitingVerification: number }
    followUpsDue: Array<{ interventionId: string; number: number; title: string; dueOn: string; overdue: boolean }>
  }
  notes: string[]
}
