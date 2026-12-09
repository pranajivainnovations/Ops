"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import {
  addAttentionNote,
  cancelWithReason,
  checkPaymentNow,
  saveFollowUp,
  type AttentionResult,
} from "./attention-actions"

/**
 * Follow-up on one order: state, reminder, notes, a payment check, and cancelling with a reason.
 *
 * ── Why cancelling lives here and not as a one-click button ───────────────────────────────────
 * Orders are no longer cancelled by the clock, so a manual cancel is a decision with a reason, and
 * the reason is the record. It asks Razorpay first (in the backend) so a payment that landed late
 * is never cancelled underneath the customer.
 */
export default function AttentionPanel({
  orderId,
  state,
  remindAtLocal,
  canCheckPayment,
  canCancel,
  paid,
}: {
  orderId: string
  state: string
  /** yyyy-MM-ddTHH:mm in IST, or "" */
  remindAtLocal: string
  canCheckPayment: boolean
  canCancel: boolean
  paid: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<AttentionResult | null>(null)
  const [note, setNote] = useState("")
  const [reason, setReason] = useState("")
  const [cancelOpen, setCancelOpen] = useState(false)

  function run(fn: () => Promise<AttentionResult>, after?: () => void) {
    setMsg(null)
    start(async () => {
      const r = await fn()
      setMsg(r)
      if (r.ok) {
        after?.()
        router.refresh()
      }
    })
  }

  const field = "w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
  const quiet = "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"

  return (
    <div className="space-y-4 text-xs">
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          run(() => saveFollowUp(orderId, String(f.get("state")), String(f.get("remindAt") ?? "")))
        }}
      >
        <label className="grid gap-1">
          <span className="text-slate-500">Follow-up</span>
          <select name="state" defaultValue={state} className={field}>
            <option value="open">Not yet followed up</option>
            <option value="following_up">Following up</option>
            <option value="resolved">Resolved — take it off the list</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-slate-500">Remind me (IST)</span>
          <input type="datetime-local" name="remindAt" defaultValue={remindAtLocal} className={field} />
        </label>
        <button type="submit" disabled={pending} className={quiet}>
          Save follow-up
        </button>
      </form>

      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => addAttentionNote(orderId, note), () => setNote(""))
        }}
      >
        <label className="grid gap-1">
          <span className="text-slate-500">Add a note</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Called the customer — will pay by evening."
            className={field}
          />
        </label>
        <button type="submit" disabled={pending || note.trim().length < 3} className={quiet}>
          Add note
        </button>
      </form>

      {canCheckPayment && (
        <div className="grid gap-1">
          <button type="button" disabled={pending} onClick={() => run(() => checkPaymentNow(orderId))} className={quiet}>
            Check payment with Razorpay
          </button>
          <p className="text-[11px] text-slate-400">
            Do this before asking the customer to pay again, so nobody pays twice.
          </p>
        </div>
      )}

      {canCancel && (
        <div className="border-t border-slate-100 pt-3">
          {!cancelOpen ? (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              Cancel this order…
            </button>
          ) : (
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!confirm("Cancel this order? This cannot be undone.")) return
                run(() => cancelWithReason(orderId, reason), () => setCancelOpen(false))
              }}
            >
              <label className="grid gap-1">
                <span className="font-semibold text-rose-800">Why is it being cancelled? (required)</span>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  required
                  minLength={5}
                  placeholder="Customer asked to cancel on the phone, 9 Dec."
                  className={field}
                />
              </label>
              <p className="text-[11px] text-slate-500">
                Razorpay is checked first; a paid order is not cancelled this way.
                {paid && " This order is paid — cancelling does not refund it; refund in Razorpay separately."}
                {" "}The reason stays in the follow-up history and is not shown to the customer.
              </p>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={pending || reason.trim().length < 5}
                  className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                >
                  Cancel order
                </button>
                <button type="button" onClick={() => setCancelOpen(false)} className={quiet}>
                  Keep it
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {pending && <p className="text-slate-500">Working…</p>}
      {msg?.error && <p className="leading-snug text-rose-700">{msg.error}</p>}
      {msg?.ok && <p className="leading-snug text-emerald-700">{msg.ok}</p>}
    </div>
  )
}
