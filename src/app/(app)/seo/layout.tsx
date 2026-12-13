import { loadSites, monitorReady } from "@/lib/seo/monitor"

import { SeoHeader } from "./tabs"

export const dynamic = "force-dynamic"

/**
 * Search & AI: the SEO Health Monitor for every website in seo.sites (one tab each), plus the
 * original CrossFriend live audit. The monitor runs on the backend every morning at 6:30 AM.
 */
export default async function SeoLayout({ children }: { children: React.ReactNode }) {
  const sites = (await monitorReady()) ? await loadSites() : []
  return (
    <main className="min-h-screen flex-1 bg-slate-50">
      <SeoHeader
        sites={sites.map((s) => ({ slug: s.slug, name: s.name, enabled: s.enabled, newErrors: s.lastDone?.counts.newErrors ?? 0 }))}
      />
      {children}
    </main>
  )
}
