import { notFound } from "next/navigation"
import QRCode from "qrcode"

import { buildKit, EMPTY_SETTINGS } from "@/lib/pranajiva/print-kit"
import {
  getKitSettings,
  listKitInserts,
  orderKitRecord,
  printKitReady,
  sampleKitRecord,
} from "@/lib/pranajiva/print-kit-data"
import KitView from "../../kit-view"

export const dynamic = "force-dynamic"
export const metadata = { title: "Print kit · PranaJiva OPS" }

/**
 * /print/pranajiva/order/<id> and /print/pranajiva/sample/<id>.
 *
 * Read-only. Opening, printing and reprinting change nothing anywhere, so a reprint is just opening
 * this page again: the balance, inserts and settings are read fresh each time.
 */
export default async function PrintKitPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params
  if (kind !== "order" && kind !== "sample") notFound()

  const record = kind === "order" ? await orderKitRecord(id) : await sampleKitRecord(id)
  if (!record) notFound()

  const ready = await printKitReady()
  const settings = (await getKitSettings()) ?? EMPTY_SETTINGS
  const kit = buildKit(record, settings, await listKitInserts(), new Date())
  if (!ready) {
    kit.problems.unshift(
      "Print kit settings are not set up on this server yet, so the return address, UPI payee and inserts are empty."
    )
  }

  const qrSvg = kit.payment?.uri
    ? await QRCode.toString(kit.payment.uri, { type: "svg", errorCorrectionLevel: "M", margin: 0 })
    : null

  const fullSizeQrSvg = record.fullSize
    ? await QRCode.toString(record.fullSize.url, { type: "svg", errorCorrectionLevel: "M", margin: 0 })
    : null

  const guideQrSvgs = await Promise.all(
    (record.guides ?? []).map((g) => QRCode.toString(g.url, { type: "svg", errorCorrectionLevel: "M", margin: 0 }))
  )

  return (
    <KitView
      kit={kit}
      qrSvg={qrSvg}
      fullSizeQrSvg={fullSizeQrSvg}
      guideQrSvgs={guideQrSvgs}
      backHref={kind === "order" ? `/pranajiva/orders/${id}` : "/pranajiva/samples"}
    />
  )
}
