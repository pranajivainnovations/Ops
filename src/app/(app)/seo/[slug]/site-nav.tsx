"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"

import { GROUPS, SCREENS, screenFor, screenHref } from "./sections"

/**
 * The Search & AI navigation for one site, shown on every screen under /seo/<slug>.
 *
 * Five headings; the active heading's screens below them; then one line saying what this screen
 * shows and what to do on it. The screen list lives in sections.ts.
 */
export function SiteNav({ slug }: { slug: string }) {
  const pathname = usePathname()
  const view = useSearchParams().get("view")
  const base = `/seo/${slug}`
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : ""
  const current = screenFor(rest, view)
  const screens = SCREENS.filter((s) => s.group === current.group)

  return (
    <div className="space-y-3 px-6 pt-5">
      <nav aria-label="Search & AI sections" className="flex flex-wrap gap-1.5">
        {GROUPS.map((g) => {
          const first = SCREENS.find((s) => s.group === g.key)!
          const on = g.key === current.group
          return (
            <Link
              key={g.key}
              href={screenHref(base, first)}
              aria-current={on ? "true" : undefined}
              className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
              }`}
            >
              {g.label}
            </Link>
          )
        })}
      </nav>
      {screens.length > 1 && (
        <nav aria-label={`${GROUPS.find((g) => g.key === current.group)!.label} screens`} className="flex flex-wrap items-center gap-1.5">
          {screens.map((s) => {
            const on = s.key === current.key
            return (
              <Link
                key={s.key}
                href={screenHref(base, s)}
                aria-current={on ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  on ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
                }`}
              >
                {s.label}
                {s.old && <span className="ml-1 font-normal text-slate-500">({s.old})</span>}
              </Link>
            )
          })}
        </nav>
      )}
      <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
        <b>{current.label}</b> shows {current.shows} <b>What to do here:</b> {current.todo}
      </p>
    </div>
  )
}
