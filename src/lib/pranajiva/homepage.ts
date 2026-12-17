/**
 * PranaJiva homepage — the rules (Phase 2B, approved 17 Dec 2026). Storage is homepage-data.ts.
 *
 * The homepage is one JSON document per saved version (pranajiva.homepage_versions). It names
 * products by handle and articles by slug and holds wording and photographs; it never stores a
 * price, stock level or ingredient — pranajiva.in reads those live from the catalogue, so a
 * homepage cannot disagree with the shop. The four pillars are not here either: they come from the
 * taxonomy (OPS → Taxonomy).
 *
 * pranajiva.in has the same defaults in src/lib/homepage-config.ts and uses them for any field that
 * is missing, so a half-filled document still renders the approved page.
 *
 * Pure: no imports, so node --test can load it directly.
 */

export const SECTION_IDS = ["campaign", "pairing", "featured", "knowledge", "routine", "gifts", "tools", "story"] as const
export type SectionId = (typeof SECTION_IDS)[number]

export const SECTION_LABELS: Record<SectionId, string> = {
  campaign: "Seasonal campaign",
  pairing: "Knowledge question + product",
  featured: "Featured products",
  knowledge: "Reading questions",
  routine: "Ayurvedic routine",
  gifts: "Gift hampers",
  tools: "Private tracker",
  story: "Our story",
}

export interface LinkText {
  label: string
  href: string
}

export interface HomepageConfig {
  version: 1
  announcement: { enabled: boolean; items: LinkText[] }
  hero: {
    eyebrow: string
    heading: string
    description: string
    primary: LinkText
    secondary: LinkText
    desktopImage: string | null
    mobileImage: string | null
    imageAlt: string
    productHandle: string | null
    variantId: string | null
  }
  pairing: { articleSlug: string | null; question: string; productHandle: string | null }
  featured: { handles: string[] }
  reading: { items: { slug: string; question: string; topic: string }[] }
  routine: { steps: { handle: string; label: string; optional: boolean }[] }
  gifts: { handles: string[] }
  campaign: {
    enabled: boolean
    startsAt: string | null
    endsAt: string | null
    eyebrow: string
    heading: string
    description: string
    cta: LinkText
    image: string | null
  }
  sections: { id: SectionId; visible: boolean }[]
}

export const LIMITS = {
  announcementItems: 3,
  featured: 8,
  reading: 3,
  routine: 6,
  gifts: 3,
  heading: 80,
  description: 220,
  label: 40,
  short: 120,
} as const

/** The homepage as approved and live on 17 Dec 2026 (Phase 2A). */
export const DEFAULT_CONFIG: HomepageConfig = {
  version: 1,
  announcement: {
    enabled: true,
    items: [
      { label: "Free delivery across India, no minimum order", href: "/shipping-policy" },
      { label: "Cash on delivery at no extra charge", href: "/shipping-policy" },
      { label: "7-day returns", href: "/return-policy" },
    ],
  },
  hero: {
    eyebrow: "Food · Care · Wellness",
    heading: "Everyday Ayurveda, from the inside out.",
    description: "Explore the herbs in your kitchen, the ingredients in your care products and the routines that suit you.",
    primary: { label: "Shop products", href: "/shop" },
    secondary: { label: "Explore the guides", href: "/knowledge" },
    desktopImage: null,
    mobileImage: null,
    imageAlt: "",
    productHandle: "tila-abhyanga-oil",
    variantId: null,
  },
  pairing: { articleSlug: "multani-mitti-or-besan-face-pack", question: "Multani Mitti or besan?", productHandle: "beetroot-face-pack" },
  featured: { handles: ["herbal-body-ubtan", "herbal-hair-cleanse-powder", "tila-abhyanga-oil", "breast-chest-massage-oil"] },
  reading: {
    items: [
      { slug: "why-ginger-chai-curdles", question: "Why does ginger chai curdle?", topic: "Food" },
      { slug: "night-screen-routine-tired-eyes", question: "How do you rest eyes after a day of screens?", topic: "Wellness" },
      { slug: "ayurvedic-morning-habits-rated", question: "Which morning habits are worth keeping?", topic: "Daily care" },
    ],
  },
  routine: {
    steps: [
      { handle: "tila-abhyanga-oil", label: "Before the bath", optional: false },
      { handle: "herbal-body-ubtan", label: "Before the bath", optional: false },
      { handle: "herbal-hair-cleanse-powder", label: "In the bath", optional: false },
      { handle: "beetroot-face-pack", label: "In the evening", optional: true },
    ],
  },
  gifts: { handles: [] },
  campaign: {
    enabled: false,
    startsAt: null,
    endsAt: null,
    eyebrow: "",
    heading: "",
    description: "",
    cta: { label: "", href: "" },
    image: null,
  },
  sections: SECTION_IDS.map((id) => ({ id, visible: id !== "campaign" })),
}

/* ── Reading a stored or submitted document ──────────────────────────────────────────────────── */

const str = (v: unknown, max: number = LIMITS.short): string => (typeof v === "string" ? v.trim().slice(0, max) : "")
const strOrNull = (v: unknown, max = 500): string | null => {
  const s = str(v, max)
  return s ? s : null
}
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const link = (v: unknown, fallback: LinkText): LinkText => {
  const o = obj(v)
  return { label: str(o.label, LIMITS.label) || fallback.label, href: str(o.href, 300) || fallback.href }
}
const handles = (v: unknown, max: number): string[] =>
  [...new Set(arr(v).map((h) => str(h, 100)).filter(Boolean))].slice(0, max)

/**
 * Any stored or submitted value → a complete document. Unknown keys are dropped, missing ones take
 * the approved defaults, lists are capped. Never throws.
 */
export function normaliseConfig(raw: unknown): HomepageConfig {
  const d = DEFAULT_CONFIG
  const r = obj(raw)
  const an = obj(r.announcement)
  const hero = obj(r.hero)
  const pairing = obj(r.pairing)
  const campaign = obj(r.campaign)

  const seen = new Set<SectionId>()
  const sections: HomepageConfig["sections"] = []
  for (const s of arr(r.sections)) {
    const o = obj(s)
    const id = o.id as SectionId
    if (SECTION_IDS.includes(id) && !seen.has(id)) {
      seen.add(id)
      sections.push({ id, visible: bool(o.visible, true) })
    }
  }
  for (const s of d.sections) if (!seen.has(s.id)) sections.push({ ...s })

  return {
    version: 1,
    announcement: {
      enabled: bool(an.enabled, d.announcement.enabled),
      items: Array.isArray(an.items)
        ? arr(an.items)
            .map((i) => link(i, { label: "", href: "" }))
            .filter((i) => i.label)
            .slice(0, LIMITS.announcementItems)
        : d.announcement.items.map((i) => ({ ...i })),
    },
    hero: {
      eyebrow: typeof hero.eyebrow === "string" ? str(hero.eyebrow, LIMITS.label) : d.hero.eyebrow,
      heading: str(hero.heading, LIMITS.heading) || d.hero.heading,
      description: str(hero.description, LIMITS.description) || d.hero.description,
      primary: link(hero.primary, d.hero.primary),
      secondary: link(hero.secondary, d.hero.secondary),
      desktopImage: strOrNull(hero.desktopImage),
      mobileImage: strOrNull(hero.mobileImage),
      imageAlt: str(hero.imageAlt, LIMITS.short),
      productHandle: "productHandle" in hero ? strOrNull(hero.productHandle, 100) : d.hero.productHandle,
      variantId: strOrNull(hero.variantId, 100),
    },
    pairing: {
      articleSlug: "articleSlug" in pairing ? strOrNull(pairing.articleSlug, 120) : d.pairing.articleSlug,
      question: str(pairing.question, LIMITS.heading) || ("articleSlug" in pairing ? "" : d.pairing.question),
      productHandle: "productHandle" in pairing ? strOrNull(pairing.productHandle, 100) : d.pairing.productHandle,
    },
    featured: { handles: "featured" in r ? handles(obj(r.featured).handles, LIMITS.featured) : [...d.featured.handles] },
    reading: {
      items: "reading" in r
        ? arr(obj(r.reading).items)
            .map((i) => {
              const o = obj(i)
              return { slug: str(o.slug, 120), question: str(o.question, LIMITS.heading), topic: str(o.topic, LIMITS.label) }
            })
            .filter((i) => i.slug)
            .slice(0, LIMITS.reading)
        : d.reading.items.map((i) => ({ ...i })),
    },
    routine: {
      steps: "routine" in r
        ? arr(obj(r.routine).steps)
            .map((s) => {
              const o = obj(s)
              return { handle: str(o.handle, 100), label: str(o.label, LIMITS.label), optional: bool(o.optional, false) }
            })
            .filter((s) => s.handle)
            .slice(0, LIMITS.routine)
        : d.routine.steps.map((s) => ({ ...s })),
    },
    gifts: { handles: handles(obj(r.gifts).handles, LIMITS.gifts) },
    campaign: {
      enabled: bool(campaign.enabled, false),
      startsAt: strOrNull(campaign.startsAt, 40),
      endsAt: strOrNull(campaign.endsAt, 40),
      eyebrow: str(campaign.eyebrow, LIMITS.label),
      heading: str(campaign.heading, LIMITS.heading),
      description: str(campaign.description, LIMITS.description),
      cta: link(campaign.cta, { label: "", href: "" }),
      image: strOrNull(campaign.image),
    },
    sections,
  }
}

/* ── Checking a document before it is published ──────────────────────────────────────────────── */

export interface CatalogueEntry {
  handle: string
  title: string
  published: boolean
  isHamper: boolean
  variants: { id: string; title: string }[]
}

export interface Issue {
  /** "error" blocks publishing; "warn" is shown but does not. */
  level: "error" | "warn"
  where: string
  message: string
}

const IMAGE_HOSTS = /^https:\/\/(pranajiva-innovations\.s3\.eu-north-1|medusa-public-images\.s3\.eu-west-1)\.amazonaws\.com\//

export const isSiteLink = (href: string): boolean => /^\/(?!\/)[^\s]*$/.test(href) || /^https:\/\/(www\.)?pranajiva\.in(\/[^\s]*)?$/.test(href)

/**
 * What is wrong with a document, against the live catalogue and the published articles. `articles`
 * null means the article list could not be read: article checks are skipped with one warning,
 * rather than blocking a publish on a network hiccup (the site skips a missing article anyway).
 */
export function validateConfig(c: HomepageConfig, catalogue: CatalogueEntry[], articles: Set<string> | null, now = new Date()): Issue[] {
  const issues: Issue[] = []
  const err = (where: string, message: string) => issues.push({ level: "error", where, message })
  const warn = (where: string, message: string) => issues.push({ level: "warn", where, message })
  const byHandle = new Map(catalogue.map((p) => [p.handle, p]))

  const product = (where: string, handle: string | null, opts: { hamper?: boolean } = {}) => {
    if (!handle) return
    const p = byHandle.get(handle)
    if (!p) return err(where, `“${handle}” is not a PranaJiva product.`)
    if (!p.published) warn(where, `${p.title} is not published, so the site will skip it.`)
    if (opts.hamper === true && !p.isHamper) err(where, `${p.title} is not a gift hamper.`)
    if (opts.hamper === false && p.isHamper) err(where, `${p.title} is a gift hamper; choose it under Gift hampers.`)
  }
  const article = (where: string, slug: string | null) => {
    if (!slug || !articles) return
    if (!articles.has(slug)) err(where, `No published article has the address “${slug}”.`)
  }
  const href = (where: string, l: LinkText, required: boolean) => {
    if (!l.label && !l.href && !required) return
    if (!l.label) err(where, "The button needs words.")
    if (!isSiteLink(l.href)) err(where, `“${l.href || "(empty)"}” is not a pranajiva.in address. Use a path such as /shop.`)
  }
  const image = (where: string, url: string | null) => {
    if (url && !IMAGE_HOSTS.test(url)) err(where, "Upload the photograph here so it is served from PranaJiva's own storage.")
  }

  if (articles === null) warn("Articles", "The article list could not be read; article addresses were not checked.")

  if (c.announcement.enabled && c.announcement.items.length === 0) err("Announcement bar", "Add at least one message, or switch the bar off.")
  c.announcement.items.forEach((i, n) => href(`Announcement ${n + 1}`, i, true))

  href("Hero main button", c.hero.primary, true)
  href("Hero second button", c.hero.secondary, true)
  image("Hero desktop photo", c.hero.desktopImage)
  image("Hero phone photo", c.hero.mobileImage)
  if ((c.hero.desktopImage || c.hero.mobileImage) && !c.hero.imageAlt) warn("Hero photo", "Describe the photograph for people using screen readers.")
  product("Hero product", c.hero.productHandle, { hamper: false })
  if (c.hero.variantId) {
    const p = c.hero.productHandle ? byHandle.get(c.hero.productHandle) : undefined
    if (!p || !p.variants.some((v) => v.id === c.hero.variantId)) err("Hero product", "The chosen pack does not belong to the hero product.")
  }
  if (!c.hero.productHandle && !c.hero.desktopImage) warn("Hero", "With no product and no photograph the hero shows a plain panel.")

  if (c.pairing.articleSlug && !c.pairing.question) err("Knowledge question", "Write the question shown above the article link.")
  article("Knowledge question", c.pairing.articleSlug)
  product("Knowledge question product", c.pairing.productHandle, { hamper: false })

  c.featured.handles.forEach((h) => product("Featured products", h, { hamper: false }))
  if (c.pairing.productHandle && c.featured.handles.includes(c.pairing.productHandle)) {
    warn("Featured products", "The knowledge-question product is also in this row; the site shows it once, above.")
  }

  c.reading.items.forEach((i, n) => {
    article(`Reading question ${n + 1}`, i.slug)
    if (!i.question) err(`Reading question ${n + 1}`, "Write the question.")
    if (i.slug === c.pairing.articleSlug) warn(`Reading question ${n + 1}`, "This is already the featured knowledge question.")
  })

  c.routine.steps.forEach((s, n) => {
    product(`Routine step ${n + 1}`, s.handle, { hamper: false })
    if (!s.label) err(`Routine step ${n + 1}`, "Say when this step is used, e.g. “Before the bath”.")
  })
  if (c.routine.steps.filter((s) => !s.optional).length === 1) warn("Routine", "A routine of one product shows no “add the steps” button.")

  c.gifts.handles.forEach((h) => product("Gift hampers", h, { hamper: true }))

  if (c.campaign.enabled) {
    if (!c.campaign.heading) err("Campaign", "The campaign needs a heading.")
    href("Campaign button", c.campaign.cta, true)
    image("Campaign photo", c.campaign.image)
    const start = c.campaign.startsAt ? new Date(c.campaign.startsAt) : null
    const end = c.campaign.endsAt ? new Date(c.campaign.endsAt) : null
    if (start && isNaN(+start)) err("Campaign", "The start date is not a date.")
    if (end && isNaN(+end)) err("Campaign", "The end date is not a date.")
    if (start && end && +end <= +start) err("Campaign", "The campaign ends before it starts.")
    if (end && +end < +now) warn("Campaign", "The end date has passed, so the campaign will not show.")
    if (!c.sections.find((s) => s.id === "campaign")?.visible) warn("Campaign", "Switched on, but its section is hidden in Sections.")
  }

  return issues
}

export const canPublish = (issues: Issue[]): boolean => !issues.some((i) => i.level === "error")

/** Which parts of the page differ, in words, for the change log. */
export function describeChanges(before: HomepageConfig, after: HomepageConfig): string[] {
  const parts: [string, keyof HomepageConfig][] = [
    ["announcement bar", "announcement"],
    ["hero", "hero"],
    ["knowledge question", "pairing"],
    ["featured products", "featured"],
    ["reading questions", "reading"],
    ["routine", "routine"],
    ["gift hampers", "gifts"],
    ["campaign", "campaign"],
    ["section order", "sections"],
  ]
  return parts.filter(([, k]) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map(([label]) => label)
}
