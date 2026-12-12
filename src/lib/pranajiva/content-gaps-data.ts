/**
 * Content gaps (Sprint 8 Phase C) — the data behind lib/pranajiva/content-gaps.ts and where its
 * findings go.
 *
 * Reads: the approved links and catalogue (ingredient-links-data), the storefront's page registry
 * (guides and holds), and the last daily SEO crawl (seo.pages, seo.page_links — the existing crawl;
 * nothing new is crawled). Writes: nothing itself — the findings are recorded through the backend in
 * GEO Readiness & Pending Actions (/ops/geo readiness_findings), which keeps each item's history.
 *
 * Runs when the PranaJiva readiness list is opened (the list's own pattern: no worker, no schedule).
 * If the registry cannot be read nothing is recorded, so earlier findings are never wrongly closed.
 */

import { callBackend } from "@/lib/backend"
import { getDbPool } from "@/lib/db"
import { contentGaps, type ContentPage, type CrawlEvidence, type Finding } from "@/lib/pranajiva/content-gaps"
import { renderLinks } from "@/lib/pranajiva/ingredient-links"
import { linksReady, loadLinkProducts, loadLinks, loadRegistry } from "@/lib/pranajiva/ingredient-links-data"

const pathOf = (url: string) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, "") || "/"
  } catch {
    return url
  }
}

/**
 * The last crawl's evidence for one site. crawl is null when it has stored no links yet; content is
 * null when it has stored no pages (then whether an article exists is not known, not "none").
 */
export async function loadCrawlEvidence(siteId: string): Promise<{ crawl: CrawlEvidence | null; content: ContentPage[] | null }> {
  const db = getDbPool()
  const [{ rows: meta }, { rows: pages }] = await Promise.all([
    db.query<{ n: number; at: string | null }>(`SELECT COUNT(*)::int AS n, MAX(seen_at) AS at FROM seo.page_links WHERE site_id = $1`, [siteId]),
    db.query<{ url: string; title: string | null; h1: string | null }>(`SELECT url, title, headings[1] AS h1 FROM seo.pages WHERE site_id = $1`, [siteId]),
  ])
  const content = pages.length
    ? pages
        .map((p) => ({ path: pathOf(p.url), title: p.title ?? "", h1: p.h1 ?? "" }))
        .filter((p) => /^\/(ingredients|knowledge)\/[^/]+$/.test(p.path)) /* guides and articles; hub pages (/knowledge/for/…) have two segments */
    : null
  if (!meta[0]?.n || !meta[0].at) return { crawl: null, content }
  const { rows: links } = await db.query<{ from_url: string; to_url: string }>(
    `SELECT DISTINCT from_url, to_url FROM seo.page_links
      WHERE site_id = $1
        AND ((from_url ~ '/shop/[^/?#]+/?$' AND to_url ~ '/ingredients/[^/?#]+/?$')
          OR (from_url ~ '/ingredients/[^/?#]+/?$' AND to_url ~ '/shop/[^/?#]+/?$'))`,
    [siteId]
  )
  return {
    crawl: {
      at: new Date(meta[0].at).toISOString(),
      pages: new Set(pages.map((p) => pathOf(p.url))),
      links: new Set(links.map((l) => `${pathOf(l.from_url)}|${pathOf(l.to_url)}`)),
    },
    content,
  }
}

export interface GapCheck {
  /** False: nothing was recorded this time (why in note); the list shows the last recorded findings. */
  checked: boolean
  note: string
  findings: Finding[]
}

/** Work the gaps out for the PranaJiva site and record them in its readiness list. */
export async function syncContentGaps(siteId: string, opsUserId: string): Promise<GapCheck> {
  if (!(await linksReady())) return { checked: false, note: "Ingredient links are not set up on this server, so content gaps were not checked.", findings: [] }
  const [links, products, registry, { crawl, content }] = await Promise.all([loadLinks(), loadLinkProducts(), loadRegistry(), loadCrawlEvidence(siteId)])
  if (!registry) {
    return {
      checked: false,
      note: "The page registry on pranajiva.in (guides and holds) could not be read, so content gaps were not re-checked. The items below are from the last check.",
      findings: [],
    }
  }
  const findings = contentGaps({ links, products, registry, rendered: renderLinks(links, products, registry), crawl, content })
  const { error } = await callBackend("/ops/geo", {
    action: "readiness_findings",
    siteId,
    family: "content_gaps",
    findings: findings.map(({ key, title, status, priority, detail, nextAction, link }) => ({ key, title, status, priority, detail, nextAction, link })),
    opsUserId,
  })
  if (error) return { checked: false, note: `Content gaps were worked out but not recorded (${error}). The items below are from the last check.`, findings }
  const open = findings.filter((f) => f.status === "pending").length
  return {
    checked: true,
    note: `Content gaps checked just now: ${findings.length} finding${findings.length === 1 ? "" : "s"}, ${open} to act on. Advisory — nothing on the site changes from here.`,
    findings,
  }
}
