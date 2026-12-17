import Link from "next/link"

import { hampersReady, loadHampers, packOptions, recentHamperChanges } from "@/lib/pranajiva/hampers-data"
import { priceLines, rupees, savingsFor } from "@/lib/pranajiva/hampers"
import { HamperEditor } from "./editor"

export const dynamic = "force-dynamic"

/**
 * PranaJiva → Hamper contents (Phase 2B). What is inside each gift hamper, priced live from the
 * catalogue, and whether pranajiva.in may show "bought separately ₹X — you save ₹Y". The saving is
 * off until someone checks the contents and switches it on, and it hides itself whenever a line
 * loses its price or is unpublished.
 */

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })

export default async function PranajivaHampersPage({ searchParams }: { searchParams: Promise<{ h?: string }> }) {
  const { h } = await searchParams
  if (!(await hampersReady())) {
    return (
      <main className="min-h-screen flex-1 bg-slate-50 px-6 py-6">
        <h1 className="text-base font-bold text-slate-900">Hamper contents</h1>
        <p className="mt-2 text-sm text-slate-600">
          Not set up yet. The hamper tables arrive with the next backend release; until then hamper pages show the
          contents written in each product&apos;s description, with no saving.
        </p>
      </main>
    )
  }
  const [hampers, packs, changes] = await Promise.all([loadHampers(), packOptions(), recentHamperChanges()])
  const current = hampers.find((x) => x.handle === h) ?? hampers[0]

  return (
    <main className="min-h-screen flex-1 bg-slate-50 px-6 py-6">
      <header className="mb-5">
        <h1 className="text-base font-bold text-slate-900">Hamper contents</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          What is inside each gift hamper. Product lines point at a real pack, so prices always come from the catalogue.
          The saving shows on pranajiva.in only after you check the contents and switch it on.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <nav className="rounded-xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {hampers.map((x) => {
              const s = savingsFor(x.showSavings, x.pricePaise, priceLines(x.lines, packs))
              return (
                <li key={x.id}>
                  <Link
                    href={`?h=${x.handle}`}
                    className={`block px-4 py-2 text-sm ${x.id === current?.id ? "bg-slate-100 font-semibold text-slate-900" : "text-slate-700 hover:bg-slate-50"}`}
                  >
                    {x.title}
                    <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                      {x.pricePaise === null ? "no price" : rupees(x.pricePaise)} · {x.lines.length} lines
                      {s ? ` · saving ${s.percent}% shown` : x.showSavings ? " · saving on, hidden by a safeguard" : ""}
                      {x.published ? "" : " · not published"}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        {current ? (
          <section className="rounded-xl border border-slate-200 bg-white px-5 py-4">
            <h2 className="mb-3 text-sm font-bold text-slate-900">{current.title}</h2>
            <HamperEditor
              key={current.id + JSON.stringify(current.lines) + current.showSavings}
              id={current.id}
              pricePaise={current.pricePaise}
              initial={current.lines}
              showSavings={current.showSavings}
              checked={current.checkedAt ? `checked ${fmt(current.checkedAt)}${current.checkedBy ? ` by ${current.checkedBy}` : ""}` : null}
              packs={packs}
            />
          </section>
        ) : (
          <p className="text-sm text-slate-600">No gift hampers in the catalogue.</p>
        )}
      </div>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white">
        <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-bold text-slate-900">Change log</h2>
        <ul className="divide-y divide-slate-100">
          {changes.length === 0 && <li className="px-5 py-3 text-xs text-slate-400">No changes yet.</li>}
          {changes.map((c, i) => (
            <li key={i} className="px-5 py-2 text-xs">
              <span className="text-slate-500">{fmt(c.at)} · {c.actor} · {c.hamper}</span>
              <p className="text-slate-800">{c.summary}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
