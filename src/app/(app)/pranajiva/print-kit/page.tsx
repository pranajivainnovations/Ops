import { ist } from "@/lib/ist"
import { listHandles } from "@/lib/pranajiva/catalogue"
import {
  EMPTY_SETTINGS,
  INSERT_AUDIENCES,
  INSERT_KINDS,
  istDate,
  returnAddressMissing,
  validVpa,
} from "@/lib/pranajiva/print-kit"
import { getKitSettings, listKitInserts, printKitReady } from "@/lib/pranajiva/print-kit-data"
import { SectionHeader } from "../_components/section"
import { InsertForm, SettingsForm } from "./forms"

export const dynamic = "force-dynamic"

/**
 * One place for everything a printed kit draws on: the return address, the UPI payee for Scan & Pay,
 * and the reusable inserts (thank-you note, product usage cards, offer cards).
 */
export default async function PrintKitSettingsPage() {
  const ready = await printKitReady()
  const settings = (await getKitSettings()) ?? { ...EMPTY_SETTINGS, updatedBy: null, updatedAt: null }
  const inserts = await listKitInserts()
  const products = await listHandles()
  const titleOf = new Map(products.map((p) => [p.handle, p.title]))
  const today = istDate(new Date())

  const missing: string[] = []
  const ret = returnAddressMissing(settings)
  if (ret.length) missing.push(`Return address: ${ret.join(", ")}`)
  if (!validVpa(settings.upiVpa) || !settings.upiPayeeName.trim()) missing.push("UPI ID and payee name")

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Print kit"
        description="What every printed kit uses: return address, UPI payee and inserts. Print a kit from an order, or from an approved sample."
      />
      <div className="space-y-4 px-6 py-4">
        {!ready && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
            The print kit tables are not set up on this server yet. Kits still print (without a return address, QR or
            inserts) until the PrintKit migration is applied.
          </p>
        )}
        {ready && missing.length > 0 && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
            <strong>Still needed:</strong> {missing.join(" · ")}. Kits print without them and are flagged in preview.
          </p>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <SettingsForm initial={settings} disabled={!ready} />
          {settings.updatedAt && (
            <p className="mt-3 text-[11px] text-slate-400">
              Last saved {ist(settings.updatedAt)} by {settings.updatedBy}
            </p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Inserts</h2>
              <p className="text-[11px] text-slate-400">
                Each applicable insert prints once per parcel, on its own page, lowest print order first.
              </p>
            </div>
            <InsertForm insert={null} products={products} disabled={!ready} />
          </div>

          <ul className="mt-4 divide-y divide-slate-100">
            {inserts.length === 0 && <li className="py-3 text-xs text-slate-500">No inserts yet.</li>}
            {inserts.map((x) => {
              const expired = Boolean(x.endsOn && x.endsOn < today)
              return (
                <li key={x.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="w-8 tabular-nums text-slate-400">{x.position}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {INSERT_KINDS[x.kind]}
                    </span>
                    <span className="font-semibold text-slate-900">{x.title}</span>
                    {!x.active && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">off</span>
                    )}
                    {expired && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        ended {x.endsOn}
                      </span>
                    )}
                    {!expired && x.endsOn && <span className="text-[11px] text-slate-500">until {x.endsOn}</span>}
                  </div>
                  <p className="mt-1 pl-10 text-[11px] text-slate-500">
                    {INSERT_AUDIENCES[x.audience]} ·{" "}
                    {x.productHandles.length
                      ? x.productHandles.map((h) => titleOf.get(h) ?? h).join(", ")
                      : "every parcel"}
                  </p>
                  <div className="pl-10">
                    <InsertForm insert={x} products={products} disabled={!ready} />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
