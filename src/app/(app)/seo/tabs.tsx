"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

export function SeoTabs({ sites }: { sites: Array<{ slug: string; name: string; newErrors: number; enabled: boolean }> }) {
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
