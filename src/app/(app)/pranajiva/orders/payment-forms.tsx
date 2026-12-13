"use client"

import { useState, useTransition } from "react"

import { rupeesToPaise } from "@/lib/pranajiva/payments"
import { recordPayment } from "./actions"

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)
const newToken = () => crypto.randomUUID()

/**
 * Record cash collected (COD) or a refund. The amount is prefilled; the operator confirms what was
 * actually collected or refunded, and on which date. A token per form means a double press records once.
 */
export default function PaymentForms({
  orderId,
  cod,
  duePaise,
  refundablePaise,
  canRefund,
  orderDay,
}: {
  orderId: string
  cod: boolean
  duePaise: number
  refundablePaise: number
  canRefund: boolean
  orderDay: string
}) {
  const [open, setOpen] = useState<null | "collection" | "refund">(null)
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null)
  const [pending, start] = useTransition()
  const [token, setToken] = useState(newToken)

  const submit = (kind: "collection" | "refund", f: FormData) => {
    const amountPaise = rupeesToPaise(String(f.get("amount") ?? ""))
    if (!amountPaise) return setMsg({ error: "Give the amount in rupees, e.g. 598 or 598.50." })
    start(async () => {
      const r = await recordPayment(orderId, kind, {
        amountPaise,
        occurredOn: String(f.get("date") ?? ""),
        method: String(f.get("method") ?? ""),
        note: String(f.get("note") ?? "") || undefined,
        reason: String(f.get("reason") ?? "") || undefined,
        reference: String(f.get("reference") ?? "").trim() || undefined,
        clientToken: token,
      })
      setMsg(r)
      if (r.ok) {
        setOpen(null)
        setToken(newToken())
      }
    })
  }

  const input = "w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {cod && duePaise > 0 && (
          <button type="button" onClick={() => setOpen(open === "collection" ? null : "collection")} className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            Record cash collected
          </button>
        )}
        {canRefund && refundablePaise > 0 && (
          <button type="button" onClick={() => setOpen(open === "refund" ? null : "refund")} className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
            Record a refund already made
          </button>
        )}
      </div>
      {open && (
        <form action={(f) => submit(open, f)} className="space-y-2 rounded-lg border border-slate-200 p-2.5">
          {open === "refund" && (
            <p className="rounded-md bg-slate-50 px-2 py-1.5 text-[11px] leading-snug text-slate-700">
              This records money <b>already refunded</b> — in Razorpay, by UPI, cash or bank transfer. It does not send any money. Make the refund first, then record the amount and the date it went out.
            </p>
          )}
          <label className="block text-[11px] text-slate-600">
            {open === "collection" ? "Amount actually collected (₹)" : "Amount already refunded (₹)"}
            <input name="amount" defaultValue={((open === "collection" ? duePaise : refundablePaise) / 100).toString()} className={input} inputMode="decimal" required />
          </label>
          <label className="block text-[11px] text-slate-600">
            {open === "collection" ? "Date collected" : "Date the refund was made"}
            <input name="date" type="date" defaultValue={istToday()} min={orderDay} max={istToday()} className={input} required />
          </label>
          <label className="block text-[11px] text-slate-600">
            How
            <select name="method" defaultValue={open === "collection" ? "cash" : cod ? "cash" : "razorpay"} className={input}>
              {open === "refund" && !cod && <option value="razorpay">Razorpay</option>}
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank transfer</option>
              <option value="other">Other</option>
            </select>
          </label>
          {open === "collection" ? (
            <label className="block text-[11px] text-slate-600">
              Note (optional, e.g. why less was collected)
              <input name="note" className={input} maxLength={500} />
            </label>
          ) : (
            <>
              <label className="block text-[11px] text-slate-600">
                Reason (kept with the order)
                <input name="reason" className={input} minLength={5} maxLength={500} required />
              </label>
              <label className="block text-[11px] text-slate-600">
                Razorpay refund id (if any)
                <input name="reference" placeholder="rfnd_…" className={input} />
              </label>
            </>
          )}
          <button type="submit" disabled={pending} className="rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50">
            {pending ? "Recording…" : open === "collection" ? "Record collection" : "Record refund already made"}
          </button>
        </form>
      )}
      {msg?.ok && <p className="text-[11px] text-emerald-700">{msg.ok}</p>}
      {msg?.error && <p className="text-[11px] text-rose-700">{msg.error}</p>}
    </div>
  )
}
