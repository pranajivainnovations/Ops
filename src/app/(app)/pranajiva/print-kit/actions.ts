"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { getDbPool } from "@/lib/db"
import {
  ADD_INSERT_SQL,
  printKitReady,
  REMOVE_INSERT_SQL,
  SAVE_SETTINGS_SQL,
  UPDATE_INSERT_SQL,
} from "@/lib/pranajiva/print-kit-data"
import {
  INSERT_AUDIENCES,
  INSERT_KINDS,
  mobile10,
  unknownFields,
  validVpa,
  type KitSettings,
} from "@/lib/pranajiva/print-kit"

/**
 * Print Kit settings — the writes. OPS's own records, written directly (like Messaging rules).
 * Uses the existing OPS permissions: anyone signed in to OPS can edit, and who saved is recorded.
 * Nothing here touches an order, a sample or a payment.
 */

export interface KitResult {
  ok?: string
  error?: string
}

async function me(): Promise<string | null> {
  const s = await getCurrentSession()
  return s?.userId ? s.email : null
}

function refresh() {
  revalidatePath("/pranajiva/print-kit")
}

const NOT_READY = "The print kit tables are not set up on this server yet. Apply the PrintKit migration first."

export async function saveKitSettings(input: KitSettings): Promise<KitResult> {
  const who = await me()
  if (!who) return { error: "Your session has expired. Sign in again." }
  if (!(await printKitReady())) return { error: NOT_READY }

  const s = Object.fromEntries(
    Object.entries(input).map(([k, v]) => [k, String(v ?? "").trim().slice(0, k === "upiVpa" ? 400 : 200)])
  ) as unknown as KitSettings

  if (s.returnPincode && !/^[1-9]\d{5}$/.test(s.returnPincode)) return { error: "Return pincode must be 6 digits." }
  if (s.returnPhone && !mobile10(s.returnPhone)) return { error: "Return phone must be a 10-digit mobile number." }
  if (s.upiVpa && !validVpa(s.upiVpa)) return { error: "That is not a UPI ID. It looks like name@bank, or a upi://pay link read from your payment QR." }
  if (s.upiVpa && !s.upiPayeeName) return { error: "Add the payee name shown to customers, as registered with the UPI ID." }

  await getDbPool().query(
    SAVE_SETTINGS_SQL,
    [
      s.returnName, s.returnLine1, s.returnLine2, s.returnCity, s.returnState, s.returnPincode, s.returnPhone,
      s.upiVpa, s.upiPayeeName, who,
    ]
  )
  refresh()
  return { ok: "Saved. New kits use these details." }
}

export interface InsertInput {
  id?: string
  kind: string
  title: string
  body: string
  audience: string
  productHandles: string[]
  active: boolean
  position: number
  endsOn: string
}

export async function saveInsert(input: InsertInput): Promise<KitResult> {
  const who = await me()
  if (!who) return { error: "Your session has expired. Sign in again." }
  if (!(await printKitReady())) return { error: NOT_READY }

  const title = input.title.trim().slice(0, 160)
  const body = input.body.trim().slice(0, 4000)
  if (!(input.kind in INSERT_KINDS)) return { error: "Pick what kind of insert this is." }
  if (!(input.audience in INSERT_AUDIENCES)) return { error: "Pick who it goes to." }
  if (!title) return { error: "Give the insert a heading." }
  if (!body) return { error: "Write the text of the insert." }
  const bad = unknownFields(`${title} ${body}`)
  if (bad.length) {
    return {
      error: `Unknown field${bad.length > 1 ? "s" : ""}: ${bad.map((b) => `{${b}}`).join(", ")}. Use {first_name}, {order_ref} or {product_name}.`,
    }
  }
  const endsOn = input.endsOn.trim()
  if (endsOn && !/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) return { error: "End date must be a date." }
  const position = Number.isFinite(input.position) ? Math.max(0, Math.min(9999, Math.round(input.position))) : 100
  const handles = [...new Set((input.productHandles ?? []).map((h) => h.trim()).filter(Boolean))].slice(0, 100)

  const db = getDbPool()
  if (input.id) {
    const { rowCount } = await db.query(
      UPDATE_INSERT_SQL,
      [input.id, input.kind, title, body, input.audience, handles, Boolean(input.active), position, endsOn, who]
    )
    if (!rowCount) return { error: "That insert no longer exists. Reload the page." }
  } else {
    await db.query(
      ADD_INSERT_SQL,
      [input.kind, title, body, input.audience, handles, Boolean(input.active), position, endsOn, who]
    )
  }
  refresh()
  return { ok: input.id ? "Insert saved." : "Insert added." }
}

export async function removeInsert(id: string): Promise<KitResult> {
  const who = await me()
  if (!who) return { error: "Your session has expired. Sign in again." }
  if (!(await printKitReady())) return { error: NOT_READY }
  await getDbPool().query(REMOVE_INSERT_SQL, [id])
  refresh()
  return { ok: "Insert removed." }
}
