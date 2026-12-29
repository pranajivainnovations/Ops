/**
 * Offers Phase 3: the "Who it is for" block in the campaign editor, as form text ⇄ the rules'
 * audience list. Pure, so it is unit-tested. The rules and their validation live in the backend
 * (services/offers/catalogue.ts); blank numbers are sent as null for the backend to name.
 */

export type AudienceDraft = {
  first_order: { on: boolean }
  returning: { on: boolean; minOrders: string; minSpend: string; minDays: string; maxDays: string }
  referred_friend: { on: boolean }
  referrer: { on: boolean; minFriends: string }
  sample_delivered: { on: boolean; withinDays: string }
  bought_product: { on: boolean; minDays: string; maxDays: string; productHandles: string[]; pillarIds: string[]; subgroupIds: string[] }
}

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v))

export function audienceDraft(list: any[] | undefined): AudienceDraft {
  const find = (t: string) => (Array.isArray(list) ? list.find((a) => a?.type === t) : undefined)
  const r = find("returning")
  const rf = find("referrer")
  const sd = find("sample_delivered")
  const bp = find("bought_product")
  return {
    first_order: { on: Boolean(find("first_order")) },
    returning: { on: Boolean(r), minOrders: s(r?.minOrders ?? 1), minSpend: r?.minSpendPaise ? String(r.minSpendPaise / 100) : "", minDays: s(r?.minDaysSinceLast), maxDays: s(r?.maxDaysSinceLast) },
    referred_friend: { on: Boolean(find("referred_friend")) },
    referrer: { on: Boolean(rf), minFriends: s(rf?.minFriends ?? 1) },
    sample_delivered: { on: Boolean(sd), withinDays: s(sd?.withinDays ?? 30) },
    bought_product: {
      on: Boolean(bp), minDays: s(bp?.minDays ?? 25), maxDays: s(bp?.maxDays ?? 60),
      productHandles: bp?.productHandles ?? [], pillarIds: bp?.pillarIds ?? [], subgroupIds: bp?.subgroupIds ?? [],
    },
  }
}

/** The rules' audience list; empty = everyone. Numbers left blank are sent as null for the backend to name. */
export function audienceRules(d: AudienceDraft): any[] {
  const n = (v: string) => (v.trim() === "" ? null : Number(v.trim()))
  const out: any[] = []
  if (d.first_order.on) out.push({ type: "first_order" })
  if (d.returning.on) {
    out.push({
      type: "returning",
      minOrders: n(d.returning.minOrders),
      ...(d.returning.minSpend.trim() ? { minSpendPaise: Math.round(Number(d.returning.minSpend) * 100) } : {}),
      ...(d.returning.minDays.trim() ? { minDaysSinceLast: n(d.returning.minDays) } : {}),
      ...(d.returning.maxDays.trim() ? { maxDaysSinceLast: n(d.returning.maxDays) } : {}),
    })
  }
  if (d.referred_friend.on) out.push({ type: "referred_friend" })
  if (d.referrer.on) out.push({ type: "referrer", minFriends: n(d.referrer.minFriends) })
  if (d.sample_delivered.on) out.push({ type: "sample_delivered", withinDays: n(d.sample_delivered.withinDays) })
  if (d.bought_product.on) {
    const b = d.bought_product
    out.push({ type: "bought_product", minDays: n(b.minDays), maxDays: n(b.maxDays), variantIds: [], productHandles: b.productHandles, pillarIds: b.pillarIds, subgroupIds: b.subgroupIds })
  }
  return out
}
