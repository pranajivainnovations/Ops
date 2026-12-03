import type { ActionType, InterventionStatus } from "./intervention-types"

/** Plain labels for Sprint 4 improvements (shared by the server pages and the client controls). */

export const ACTION_LABEL: Record<ActionType, string> = {
  content: "Page content",
  factual: "Factual correction",
  technical: "Technical SEO",
  catalogue: "Product / catalogue",
  internal_links: "Internal links",
  external_authority: "External authority (Sprint 5)",
  marketplace: "Marketplace (Sprint 5)",
  social: "Social / video",
  business_decision: "Business decision",
}

export const ACTION_HINT: Record<ActionType, string> = {
  content: "Improve what an existing page says, or propose a page through the existing Research and CMS workflow",
  factual: "Correct a fact on the site against the approved facts",
  technical: "Indexing, canonical, sitemap, status or markup",
  catalogue: "Product facts live in the Catalogue; change them there",
  internal_links: "Links between the site's own pages",
  external_authority: "Mentions on other websites — tracked now, worked on in Sprint 5",
  marketplace: "Marketplace listings — tracked now, worked on in Sprint 5",
  social: "Reels, videos and posts that already exist in social production",
  business_decision: "An owner decision (disclosure, pricing, range) — not a content task",
}

export const STATUS_LABEL: Record<InterventionStatus, [string, "slate" | "emerald" | "amber" | "rose" | "sky" | "violet"]> = {
  proposed: ["Proposed", "slate"],
  approved: ["Approved", "sky"],
  in_progress: ["In progress", "amber"],
  implemented: ["Implemented", "violet"],
  verified: ["Verified", "emerald"],
  closed: ["Closed", "slate"],
}

export const OFF_SITE: ReadonlySet<ActionType> = new Set(["external_authority", "marketplace", "social", "business_decision"])

export const ivRef = (n: number) => `IV-${n}`
