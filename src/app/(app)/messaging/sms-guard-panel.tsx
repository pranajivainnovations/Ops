import { ist } from "@/lib/ist"
import { ALERT_TITLE, recentSmsAlerts, smsGuard } from "@/lib/sms-guard"
import { resolveSmsAlert, saveSmsGuard } from "./sms-guard-actions"

const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
const label = "mb-1 block text-xs font-semibold text-slate-600"

/** SMS alerts, the limits behind them, and what MSG91 says is left. */
export default async function SmsGuardPanel() {
  const guard = await smsGuard()
  if (!guard) return null
  const alerts = await recentSmsAlerts()

  return (
    <section id="sms-alerts" className="mb-10">
      <h2 className="text-sm font-bold text-slate-900">SMS alerts and limits</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        The free-sample page has its own daily codes. When they, the samples, or the SMS balance run out, only that page
        stops. Account and checkout sign-in carry on while there is balance.
      </p>

      <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
        <Fact label="Codes sent today" value={String(guard.codesToday)} />
        <Fact label="For the sample page" value={`${guard.sampleCodesToday} of ${guard.sampleCodesPerDay}`} />
        <Fact
          label="MSG91 balance"
          value={guard.balanceTrusted && guard.balance !== null ? String(guard.balance) : "Unknown"}
          note={
            guard.balanceTrusted
              ? `Checked ${ist(guard.balanceCheckedAt)}`
              : guard.balance === 0
                ? "MSG91 reports 0, which cannot be confirmed from here. Check it in MSG91. Samples are not paused because of this."
                : guard.balanceCheckedAt ? "The last reading failed. Check it in MSG91." : "Not read yet"
          }
        />
      </dl>

      <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {alerts.length === 0 && <li className="px-4 py-4 text-xs text-slate-500">No alerts yet.</li>}
        {alerts.map((a) => (
          <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs">
            <div className="min-w-0 flex-1">
              <p className={`font-semibold ${a.resolvedAt ? "text-slate-500" : "text-rose-800"}`}>{ALERT_TITLE[a.kind] ?? a.kind}</p>
              <p className="mt-0.5 text-slate-600">{a.detail}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                First seen {ist(a.firstSeenAt)}
                {a.occurrences > 1 ? ` · ${a.occurrences} times, last ${ist(a.lastSeenAt)}` : ""}
                {a.resolvedAt ? ` · closed ${ist(a.resolvedAt)} (${a.resolvedBy ?? "unknown"})` : ""}
              </p>
            </div>
            {!a.resolvedAt && (
              <form action={resolveSmsAlert}>
                <input type="hidden" name="id" value={a.id} />
                <button className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50">Mark as dealt with</button>
              </form>
            )}
          </li>
        ))}
      </ul>

      <form action={saveSmsGuard} className="mt-3 grid items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <label>
          <span className={label}>Sample-page codes a day</span>
          <input className={input} name="sampleCodesPerDay" type="number" min={0} max={5000} defaultValue={guard.sampleCodesPerDay} required />
        </label>
        <label>
          <span className={label}>Alert at this many codes an hour</span>
          <input className={input} name="unusualPerHour" type="number" min={5} max={5000} defaultValue={guard.unusualPerHour} required />
        </label>
        <label>
          <span className={label}>Warn when MSG91 balance is under</span>
          <input className={input} name="lowBalanceAt" type="number" min={0} defaultValue={guard.lowBalanceAt} required />
        </label>
        <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">Save limits</button>
      </form>
    </section>
  )
}

function Fact({ label: name, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <dt className="font-semibold text-slate-500">{name}</dt>
      <dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{value}</dd>
      {note && <dd className="text-[11px] text-slate-500">{note}</dd>}
    </div>
  )
}
