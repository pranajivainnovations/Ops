/** Labels for the external presence register (server pages and client controls). Plain data. */

export const CHANNEL_LABEL: Record<string, string> = {
  website: "Website",
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  x: "X",
  google_business: "Google Business Profile",
  amazon: "Amazon",
  flipkart: "Flipkart",
  meesho: "Meesho",
  nykaa: "Nykaa",
  marketplace: "Other marketplace",
  publication: "Publication",
  podcast: "Podcast",
  event: "Event / workshop",
  directory: "Directory",
  other: "Other",
}

export const KIND_LABEL: Record<string, string> = { profile: "Profile / account", listing: "Listing", mention: "Mention", content: "Content (video, post)" }

export const STATUS_LABEL: Record<string, string> = {
  proposed: "Proposed",
  verified: "Verified",
  needs_review: "Needs review",
  unavailable: "Unavailable",
  retired: "Retired",
}

export const STATUS_TONE: Record<string, "slate" | "emerald" | "amber" | "rose" | "sky" | "violet"> = {
  proposed: "slate",
  verified: "emerald",
  needs_review: "amber",
  unavailable: "rose",
  retired: "slate",
}

export const ACCESS_LABEL: Record<string, string> = {
  public: "Public — I could see it",
  login: "Needed a login",
  blocked: "Blocked",
  not_found: "Gone (not found)",
  unknown: "Could not tell",
}

export const DISCLOSURE_LABEL: Record<string, string> = { none: "Not sponsored", sponsored: "Sponsored", affiliate: "Affiliate", gifted: "Gifted product", unknown: "Not checked" }

export const LINKS_LABEL: Record<string, string> = { yes: "Links to pranajiva.in", no: "No link", unknown: "Not checked" }

/** Where an entry is counted. These groups are never added together. */
export const BUCKET_LABEL: Record<string, string> = {
  official: "Official (PranaJiva's own)",
  commercial: "Commercial (marketplaces, sellers)",
  partner: "Partners and events",
  independent: "Independent mentions",
  paid: "Sponsored, affiliate or gifted",
  unrelated: "Same name, other organisation",
  unknown: "Not decided yet",
}

export const RESULT_LABEL: Record<string, string> = {
  aligned: "Aligned",
  conflict: "Conflict",
  unknown: "Unknown",
  channel_variation: "Legitimate channel difference",
  review: "Review",
}

export const RESULT_TONE: Record<string, "slate" | "emerald" | "amber" | "rose" | "sky" | "violet"> = {
  aligned: "emerald",
  conflict: "rose",
  unknown: "slate",
  channel_variation: "sky",
  review: "amber",
}

export const FIELD_LABEL: Record<string, string> = {
  name: "Name",
  website: "Website link",
  handle: "Handle",
  bio: "Bio / description",
  seller: "Seller",
  title: "Product title",
  sku: "SKU",
  price: "Price",
  availability: "Availability",
  claims: "Claims (certified, organic, tested…)",
}
