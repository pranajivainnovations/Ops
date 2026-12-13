"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

type SiteTab = { slug: string; name: string; newErrors: number; enabled: boolean }

/**
 * The Search & AI header. Inside a PranaJiva screen it names the brand and hides the all-sites tabs:
 * the PranaJiva menu already put the person in that brand, and a CrossFriend tab there is a way out of it.
 */
export function SeoHeader({ sites }: { sites: SiteTab[] }) {
  const path = usePathname()
  const brandSite = sites.find((s) => s.slug === "pranajiva" && (path === "/seo/pranajiva" || path.startsWith("/seo/pranajiva/")))
  if (brandSite)
    return (
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <h1 className="text-base font-bold text-slate-900">Search &amp; AI — {brandSite.name}</h1>
        <p className="mt-1 max-w-3xl text-xs text-slate-500">
          How easily people find PranaJiva on Google, Bing and AI assistants, and what to do next to make it easier.
        </p>
      </header>
    )
  return (
    <>
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <h1 className="text-base font-bold text-slate-900">Search &amp; AI — SEO health</h1>
        <p className="mt-1 max-w-3xl text-xs text-slate-500">
          Every morning each website is crawled the way Google sees it — sitemap, indexing, titles, structured data, links, images and
          the Merchant feed — and problems are grouped by cause, with what to do about each.
        </p>
      </header>
      <SeoTabs sites={sites} />
    </>
  )
}

export function SeoTabs({ sites }: { sites: SiteTab[] }) {
  const path = usePathname()
  const tabs = [
    { href: "/seo", label: "All sites", exact: true, badge: 0 },
    ...sites.map((s) => ({ href: `/seo/${s.slug}`, label: s.enabled ? s.name : `${s.name} (off)`, exact: false, badge: s.newErrors })),
    { href: "/seo/live", label: "Live audit (CrossFriend)", exact: false, badge: 0 },
  ]
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-6" aria-label="SEO sections">
      {tabs.map((t) => {
        const active = t.exact ? path === t.href : path === t.href || path.startsWith(`${t.href}/`)
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
              active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
            {t.badge > 0 && (
              <span className="ml-1.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">{t.badge}</span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
