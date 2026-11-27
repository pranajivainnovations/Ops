"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import type { Result } from "./actions"

export const box =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
export const label = "text-[11px] font-semibold uppercase tracking-wide text-slate-500"
export const hint = "mt-1 block text-[11px] text-slate-500"
export const primary =
  "rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
export const ghost =
  "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 disabled:opacity-50"
export const danger =
  "rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:border-rose-300 disabled:opacity-50"

export function Note({ result }: { result: Result | null | undefined }) {
  if (!result?.error && !result?.ok) return null
  return (
    <p className={`text-xs ${result.error ? "text-rose-700" : "text-emerald-700"}`} role="status">
      {result.error ?? result.ok}
    </p>
  )
}

export function Chip({ children, tone = "bg-slate-100 text-slate-600" }: { children: React.ReactNode; tone?: string }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{children}</span>
}

const TABS = [
  { href: "/pranajiva/instagram", label: "Overview", exact: true },
  { href: "/pranajiva/instagram/inbox", label: "Comments", badge: "inbox" as const },
  { href: "/pranajiva/instagram/messages", label: "Messages", badge: "unread" as const },
  { href: "/pranajiva/instagram/campaigns", label: "Campaigns" },
  { href: "/pranajiva/instagram/templates", label: "Saved replies" },
  { href: "/pranajiva/instagram/posts", label: "Posts" },
  { href: "/pranajiva/instagram/insights", label: "Insights" },
  { href: "/pranajiva/instagram/competitors", label: "Competitors" },
  { href: "/pranajiva/instagram/settings", label: "Settings" },
]

export function Tabs({ inbox, unread }: { inbox: number; unread: number }) {
  const path = usePathname()
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-6" aria-label="Instagram sections">
      {TABS.map((t) => {
        const active = t.exact ? path === t.href : path.startsWith(t.href)
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
              active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
            {t.badge && (t.badge === "inbox" ? inbox : unread) > 0 && (
              <span className="ml-1.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {t.badge === "inbox" ? inbox : unread}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
