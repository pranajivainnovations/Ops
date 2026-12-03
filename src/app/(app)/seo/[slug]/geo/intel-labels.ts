/** Labels shared by the Stage 3 screens (server pages and client controls). Plain data. */

export const CATEGORY_LABEL: Record<string, string> = {
  direct: "Direct competitor",
  leader: "Category leader",
  publisher: "Publisher / educator",
  marketplace: "Marketplace",
  service: "Service (workshops, gifting)",
  name_clash: "Name clash",
}

/** Discovered names grouped by what they most likely are (rules-v2 suggestion; a person decides). */
export const KIND_GROUPS: Array<{ key: string; label: string; hint: string }> = [
  { key: "direct", label: "Brands", hint: "Commercial brands — possible competitors" },
  { key: "service", label: "Services", hint: "Clinics, retreats, schools, workshop providers — not product competitors" },
  { key: "marketplace", label: "Marketplaces & retailers", hint: "Places to buy — a channel, not a competitor" },
  { key: "publisher", label: "Publishers", hint: "Blogs, magazines, media — possible authority sources" },
  { key: "unknown", label: "Not yet known", hint: "The answers do not say what it is — check its website" },
]

export const SOURCE_LABEL: Record<string, string> = {
  owned: "Owned",
  editorial: "Editorial / publisher",
  institution: "Expert / educational institution",
  directory: "Directory / business listing",
  partner: "Partner / event",
  marketplace: "Marketplace",
  community: "Community / social",
  competitor: "Competitor",
  name_clash: "Same name, other organisation",
  navigation: "Search / maps / navigation",
  unknown: "Unknown",
}

/** Who a website or entry belongs to — kept apart from what kind of website it is. */
export const AFFILIATION_LABEL: Record<string, string> = {
  owned: "PranaJiva's own",
  partner: "Partner",
  commercial: "Commercial (seller, marketplace, brand)",
  independent: "Independent",
  unrelated: "Unrelated (same name)",
  unknown: "Not decided",
}
