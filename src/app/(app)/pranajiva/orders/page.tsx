import Link from "next/link"

import { ist } from "@/lib/ist"
import { listOrders, PAYMENT, rupees, STATUS, type OrderListRow } from "@/lib/pranajiva/orders"
import { SectionHeader, StatCard } from "../_components/section"
import MoveButton from "./move-button"
import { age, getAttentionQueue, getAttentionSettings, LEVEL, STATE, type AttentionRow, type AttentionSettings } from "@/lib/pranajiva/attention"
import { saveAttentionSettings } from "./attention-actions"

export const dynamic = "force-dynamic"

/**
 * PranaJiva's orders.
 *
 * ── Why "To dispatch" is the first and loudest thing ──────────────────────────────────────────
 * It is the only group where nothing is happening and the clock is running. A jar on a shelf and a
 * paid order are two facts that only become a delivery when somebody puts them in a box, and that
 * is the single thing this screen exists to prompt. Everything else here is a record.
 *
 * ── Why the dispatch action is on the list, not only on the order ─────────────────────────────
 * Because the common day is five orders going out together, and making that five page loads and
 * five backs would be a worse tool than the spreadsheet it replaces. The order page is for the one
 * you need to look into.
 */
export default async function PranajivaOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ settings?: string }>
}) {
  const [all, attention, settings, sp] = await Promise.all([
    listOrders(),
    getAttentionQueue(),
    getAttentionSettings(),
    searchParams,
  ])

  /**
   * Test orders, left out of everything below.
   *
   * Excluded by a person, reversibly (seo.order_exclusions), never by guessing. Several of them are
   * paid and still "placed", so without this they would sit at the top of the dispatch queue and
   * inflate takings. They stay listed at the very bottom so nothing disappears without trace.
   */
  const tests = all.filter((o) => o.excludedReason)
  const orders = all.filter((o) => !o.excludedReason)

  const waiting = orders.filter(
    (o) => o.status === "placed" || o.status === "accepted" || o.status === "making"
  )

  /**
   * An order whose card payment never landed is not work.
   *
   * It is what a shopper leaves behind when they close the Razorpay window: a real order row with
   * nothing paid against it. Two of the first eight were exactly that. Left in the dispatch queue
   * they look identical to a paid order and the only thing standing between them and a parcel
   * posted for free is somebody reading the payment column — so they get their own group instead.
   *
   * Cash is the opposite case and stays in the queue: `awaiting` is the correct and permanent state
   * of a COD order until it is handed over.
   */
  const unpaid = waiting.filter(
    (o) => o.paymentMethod !== "cod" && o.paymentStatus !== "paid"
  )
  const toDispatch = waiting.filter((o) => !unpaid.includes(o))
  const onTheWay = orders.filter((o) => o.status === "out_for_delivery")
  const closed = orders.filter((o) => o.status === "delivered" || o.status === "cancelled")

  const takings = orders
    .filter((o) => o.paymentStatus === "paid")
    .reduce((sum, o) => sum + o.payablePaise, 0)

  /* Cash still to collect at the door — money the business is owed, which is a different number
     from takings and the one that goes missing if an order is marked delivered without it. */
  const toCollect = orders
    .filter((o) => o.paymentMethod === "cod" && o.paymentStatus === "awaiting" && o.status !== "cancelled")
    .reduce((sum, o) => sum + o.payablePaise, 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Orders"
        description="Everything bought on pranajiva.in. Mark an order on its way when it leaves, and delivered when it lands — the customer is told at each step, and a cash order is also marked paid when you mark it delivered."
      />

      <div className="space-y-6 px-6 py-4">
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="To dispatch"
            value={toDispatch.length}
            hint={toDispatch.length ? "Waiting on somebody to send them" : "Nothing waiting"}
          />
          <StatCard label="On the way" value={onTheWay.length} />
          <StatCard label="Paid, all time" value={rupees(takings)} />
          <StatCard
            label="Cash to collect"
            value={rupees(toCollect)}
            hint="On delivery, not yet received"
            tone={toCollect ? "default" : "muted"}
          />
        </section>

        {attention && <AttentionSection rows={attention} />}

        <Group
          title="To dispatch"
          hint="Paid for, or cash on delivery, and not yet sent. Pressing On the way texts the customer."
          rows={toDispatch}
          emphasis
        />
        <Group
          title="Not paid — do not send"
          hint="The online payment has not completed. Nothing goes out until it does. These are never cancelled automatically — open the order to check the payment with Razorpay, note your follow-up, or cancel with a reason."
          rows={unpaid}
          action="cancel"
        />
        <Group
          title="On the way"
          hint="Sent. Mark delivered when it arrives — for a cash order that is also when the money is recorded."
          rows={onTheWay}
        />
        <Group title="Delivered and cancelled" rows={closed} />

        {tests.length > 0 && (
          <details className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3">
            <summary className="cursor-pointer text-xs font-semibold text-slate-600">
              Test orders left out of this screen ({tests.length})
            </summary>
            <p className="mt-1 text-xs text-slate-500">
              Kept exactly as they were, but not counted in any queue or total above. To count one
              again, restore it under SEO → PranaJiva → GEO → Impact → Test orders.
            </p>
            <ul className="mt-2 divide-y divide-slate-100 text-xs">
              {tests.map((o) => (
                <li key={o.id} className="flex flex-wrap gap-x-3 py-1.5">
                  <Link href={`/pranajiva/orders/${o.id}`} className="font-mono font-semibold text-slate-900 hover:underline">
                    #{o.displayId}
                  </Link>
                  <span className="tabular-nums text-slate-600">{rupees(o.payablePaise)}</span>
                  <span className="text-slate-500">{STATUS[o.status].label} · {PAYMENT[o.paymentStatus]?.label ?? o.paymentStatus}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {settings && <SettingsForm settings={settings} status={sp.settings} />}

        {all.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-xs text-slate-500">
            No PranaJiva orders yet.
          </p>
        )}
      </div>
    </div>
  )
}

function Group({
  title,
  hint,
  rows,
  emphasis,
  action = "advance",
}: {
  title: string
  hint?: string
  rows: OrderListRow[]
  emphasis?: boolean
  /** `cancel` on the unpaid group, where moving the order forward is the wrong thing to offer. */
  action?: "advance" | "cancel"
}) {
  if (!rows.length) return null

  return (
    <section>
      <h2 className="flex items-baseline gap-2 text-sm font-semibold text-slate-900">
        {title}
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
            emphasis ? "bg-amber-100 text-amber-900" : "bg-slate-200 text-slate-700"
          }`}
        >
          {rows.length}
        </span>
      </h2>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}

      <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-semibold">Order</th>
                <th className="px-4 py-2 font-semibold">Customer</th>
                <th className="px-4 py-2 font-semibold">What</th>
                <th className="px-4 py-2 text-right font-semibold">Amount</th>
                <th className="px-4 py-2 font-semibold">Payment</th>
                <th className="px-4 py-2 font-semibold">Status</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((o) => (
                <Row key={o.id} order={o} action={action} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

function Row({
  order,
  action,
}: {
  order: OrderListRow
  action: "advance" | "cancel"
}) {
  const status = STATUS[order.status]
  const payment = PAYMENT[order.paymentStatus] ?? { label: order.paymentStatus, tone: "text-slate-600" }

  return (
    <tr className="align-top hover:bg-slate-50/60">
      <td className="px-4 py-3 whitespace-nowrap">
        <Link
          href={`/pranajiva/orders/${order.id}`}
          className="font-mono font-semibold text-slate-900 underline-offset-2 hover:underline"
        >
          #{order.displayId}
        </Link>
        <p className="mt-0.5 text-[11px] text-slate-400">
          {ist(order.createdAt)}
        </p>
      </td>

      <td className="px-4 py-3">
        <p className="font-medium text-slate-800">{order.customerName}</p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          {order.customerMobile ?? "no number"}
          {order.city ? ` · ${order.city}` : ""}
        </p>
      </td>

      <td className="max-w-xs px-4 py-3 text-slate-600">{order.itemSummary || "—"}</td>

      <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900 whitespace-nowrap">
        {rupees(order.payablePaise)}
        {order.creditAppliedPaise > 0 && (
          <p className="mt-0.5 text-[11px] font-normal text-slate-400">
            after {rupees(order.creditAppliedPaise)} credit
          </p>
        )}
      </td>

      <td className="px-4 py-3 whitespace-nowrap">
        <span className={`font-semibold ${payment.tone}`}>{payment.label}</span>
        <p className="mt-0.5 text-[11px] text-slate-400">
          {order.paymentMethod === "cod" ? "On delivery" : "Online"}
        </p>
      </td>

      <td className="px-4 py-3 whitespace-nowrap">
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.chip}`}>
          {status.label}
        </span>
      </td>

      <td className="px-4 py-3 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-2">
        {order.status !== "cancelled" && (
          <Link
            href={`/print/pranajiva/order/${order.id}`}
            target="_blank"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Print kit
          </Link>
        )}
        {action === "cancel" ? (
          <Link
            href={`/pranajiva/orders/${order.id}`}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Follow up
          </Link>
        ) : (
          <>
            {(order.status === "placed" ||
              order.status === "accepted" ||
              order.status === "making") && (
              <MoveButton orderId={order.id} next="out_for_delivery" label="On the way" />
            )}
            {order.status === "out_for_delivery" && (
              <MoveButton orderId={order.id} next="delivered" label="Delivered" />
            )}
          </>
        )}
        </div>
      </td>
    </tr>
  )
}

/**
 * Orders requiring attention.
 *
 * ── Why this replaced automatic cancellation ──────────────────────────────────────────────────
 * The 24-hour sweep cancelled orders nobody had looked at, including a genuine cash order (#1091).
 * Now nothing is cancelled by the clock: a late order rises here instead — flagged, then escalated,
 * then critical — and stays until somebody follows up, resolves it, or cancels it with a reason.
 * The thresholds are the settings at the bottom of this page.
 */
function AttentionSection({ rows }: { rows: AttentionRow[] }) {
  const now = Date.now()
  return (
    <section id="attention">
      <h2 className="flex items-baseline gap-2 text-sm font-semibold text-slate-900">
        Orders requiring attention
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
            rows.some((r) => r.level === "critical") ? "bg-rose-600 text-white" : rows.length ? "bg-amber-100 text-amber-900" : "bg-slate-200 text-slate-700"
          }`}
        >
          {rows.length}
        </span>
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">
        Failed or unfinished online payments, and orders not sent out in time. Nothing here is
        cancelled automatically — follow up, resolve, or cancel with a reason on the order.
      </p>

      {rows.length === 0 ? (
        <p className="mt-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-4 text-center text-xs text-slate-500">
          Nothing needs attention.
        </p>
      ) : (
        <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-semibold">Order</th>
                  <th className="px-4 py-2 font-semibold">Level</th>
                  <th className="px-4 py-2 font-semibold">Reason</th>
                  <th className="px-4 py-2 text-right font-semibold">Age</th>
                  <th className="px-4 py-2 text-right font-semibold">Amount</th>
                  <th className="px-4 py-2 font-semibold">Follow-up</th>
                  <th className="px-4 py-2 font-semibold">Latest note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const due = r.remindAt && new Date(r.remindAt).getTime() <= now
                  return (
                    <tr key={r.orderId} className="align-top hover:bg-slate-50/60">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link href={`/pranajiva/orders/${r.orderId}`} className="font-mono font-semibold text-slate-900 underline-offset-2 hover:underline">
                          #{r.displayId}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-slate-400">{r.paymentMethod === "cod" ? "Cash" : "Online"}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${LEVEL[r.level].chip}`}>
                          {LEVEL[r.level].label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-800">
                        {r.reason}
                        {r.paymentFailure && <p className="mt-0.5 text-[11px] text-rose-700">{r.paymentFailure}</p>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-slate-700">{age(r.ageMinutes)}</td>
                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap font-semibold text-slate-900">{rupees(r.payablePaise)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-slate-700">{STATE[r.state]}</span>
                        {r.remindAt && (
                          <p className={`mt-0.5 text-[11px] ${due ? "font-semibold text-rose-700" : "text-slate-400"}`}>
                            {due ? "Reminder due " : "Remind "}
                            {ist(r.remindAt)}
                          </p>
                        )}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-slate-600">
                        {r.lastNote ?? <span className="text-slate-400">—</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}

function SettingsForm({ settings, status }: { settings: AttentionSettings; status?: string }) {
  const field = "w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums text-slate-800"
  return (
    <details id="attention-settings" className="rounded-xl border border-slate-200 bg-white px-4 py-3" open={Boolean(status)}>
      <summary className="cursor-pointer text-xs font-semibold text-slate-700">Attention settings</summary>
      <form action={saveAttentionSettings} className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-xs">
          <span className="text-slate-500">Flag an unfinished online payment after (minutes)</span>
          <input name="paymentPendingMinutes" type="number" min={1} max={1440} defaultValue={settings.paymentPendingMinutes} className={field} />
        </label>
        <label className="grid gap-1 text-xs">
          <span className="text-slate-500">Escalate after (hours)</span>
          <input name="escalateHours" type="number" min={1} max={720} defaultValue={settings.escalateHours} className={field} />
        </label>
        <label className="grid gap-1 text-xs">
          <span className="text-slate-500">Critical after (hours)</span>
          <input name="criticalHours" type="number" min={2} max={1440} defaultValue={settings.criticalHours} className={field} />
        </label>
        <label className="grid gap-1 text-xs sm:col-span-3">
          <span className="text-slate-500">
            Who may cancel orders (OPS sign-in emails, comma-separated). Nobody can cancel until at least one person is named here.
          </span>
          <input name="cancelAllowedEmails" defaultValue={settings.cancelAllowedEmails.join(", ")} className={field} />
        </label>
        <div className="flex items-center gap-3 sm:col-span-3">
          <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">
            Save settings
          </button>
          {status === "saved" && <span className="text-xs text-emerald-700">Saved.</span>}
          {status === "invalid" && (
            <span className="text-xs text-rose-700">Not saved — critical must be longer than escalate, and every number at least 1.</span>
          )}
          <span className="text-[11px] text-slate-400">
            The owner texts for escalated and critical orders are switched on in Messaging.
          </span>
        </div>
      </form>
    </details>
  )
}
