import { loadSites, monitorReady } from "@/lib/seo/monitor"

import { SeoTabs } from "./tabs"

export const dynamic = "force-dynamic"

/**
 * Search & AI: the SEO Health Monitor for every website in seo.sites (one tab each), plus the
 * original CrossFriend live audit. The monitor runs on the backend every morning at 6:30 AM.
 */
export default async function SeoLayout({ children }: { children: React.ReactNode }) {
  const sites = (await monitorReady()) ? await loadSites() : []
  return (
    <main className="min-h-screen flex-1 bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <h1 className="text-base font-bold text-slate-900">Search &amp; AI — SEO health</h1>
        <p className="mt-1 max-w-3xl text-xs text-slate-500">
          Every morning each website is crawled the way Google sees it — sitemap, indexing, titles, structured data, links, images and
          the Merchant feed — and problems are grouped by cause, with what to do about each.
        </p>
      </header>
      <SeoTabs
        sites={sites.map((s) => ({ slug: s.slug, name: s.name, enabled: s.enabled, newErrors: s.lastDone?.counts.newErrors ?? 0 }))}
      />
      {children}
    </main>
  )
}
