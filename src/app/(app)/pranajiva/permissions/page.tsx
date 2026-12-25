import { getCurrentSession } from "@/lib/auth"
import { getDbPool } from "@/lib/db"
import { ist } from "@/lib/ist"
import { stockReady } from "@/lib/pranajiva/stock-data"
import { SectionHeader } from "../_components/section"
import { PermissionBox } from "./forms"

export const dynamic = "force-dynamic"

/* Labels only; the list the backend enforces is services/ops-auth PERMISSIONS. */
const PERMS: { key: string; label: string; help: string }[] = [
  { key: "permissions.manage", label: "Manage permissions", help: "Grant and remove these permissions." },
  { key: "features.manage", label: "Switch features", help: "Turn Offers or Stock tracking on or off." },
  { key: "offers.publish", label: "Publish offers", help: "Publish, pause, resume and end campaigns." },
  { key: "offers.margin_override", label: "Override margin", help: "Publish despite a critical margin warning, with a reason." },
  { key: "stock.adjust", label: "Adjust stock", help: "Counts, adjustments, returns and stock settings." },
]

/**
 * Who may do the sensitive things on the Stock and Offers pages. Separate from order cancellation,
 * which keeps its own list. Every grant and removal is recorded below.
 */
export default async function PermissionsPage() {
  if (!(await stockReady())) {
    return (
      <Shell>
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          The permission tables are not set up on this server yet. Apply the OffersAndStock migration.
        </p>
      </Shell>
    )
  }
  const session = await getCurrentSession()
  const db = getDbPool()
  const [{ rows: users }, { rows: grants }, { rows: log }] = await Promise.all([
    db.query(`SELECT lower(email) AS email, name FROM baker_network.ops_users WHERE is_active ORDER BY lower(email)`),
    db.query(`SELECT email, permission, granted_by, granted_at FROM ops_auth.permission_grants WHERE revoked_at IS NULL`),
    db.query(
      `SELECT actor, action, target_kind, target_id, detail, created_at FROM ops_auth.audit_log ORDER BY created_at DESC, id DESC LIMIT 80`
    ),
  ])
  const held = new Set(grants.map((g) => `${g.email}|${g.permission}`))
  const nobodyManages = !grants.some((g) => g.permission === "permissions.manage")
  const me = (session?.email ?? "").toLowerCase()

  return (
    <Shell>
      {nobodyManages && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          Nobody can manage permissions yet. The first person to tick “Manage permissions” for themselves becomes the
          one who hands out the rest — the owner should do this first. After that, only people holding it can change anything here.
        </p>
      )}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs">
            <thead>
              <tr className="text-[11px] text-slate-500">
                <th className="py-1 text-left font-normal">OPS account</th>
                {PERMS.map((p) => (
                  <th key={p.key} className="px-2 py-1 text-center font-semibold" title={p.help}>
                    {p.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.email} className="border-t border-slate-100">
                  <td className="py-2 pr-2 text-slate-800">
                    {u.name ? `${u.name} · ` : ""}
                    {u.email}
                    {u.email === me && <span className="ml-1 text-[11px] text-slate-400">(you)</span>}
                  </td>
                  {PERMS.map((p) => (
                    <td key={p.key} className="px-2 py-2 text-center">
                      <PermissionBox email={u.email} permission={p.key} held={held.has(`${u.email}|${p.key}`)} label={p.label} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-3 space-y-0.5 text-[11px] text-slate-500">
          {PERMS.map((p) => (
            <li key={p.key}>
              <strong className="text-slate-700">{p.label}</strong> — {p.help}
            </li>
          ))}
          <li>Cancelling orders is separate and unchanged.</li>
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Activity</h2>
        <p className="text-[11px] text-slate-500">Permission changes, stock changes, switches and offer publishing. Latest 80; cannot be edited.</p>
        {log.length === 0 ? (
          <p className="mt-2 text-[11px] text-slate-500">Nothing yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-xs">
            {log.map((l, i) => (
              <li key={i} className="flex flex-wrap gap-2 py-1.5">
                <span className="w-36 shrink-0 text-slate-500">{ist(new Date(l.created_at).toISOString())}</span>
                <span className="w-56 shrink-0 text-slate-700">{l.actor}</span>
                <span className="font-semibold text-slate-800">{l.action}</span>
                <span className="text-slate-500">
                  {l.target_id ? `${l.target_kind ?? ""} ${String(l.target_id).slice(0, 40)}` : ""} {describe(l.detail)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  )
}

function describe(d: unknown): string {
  if (!d || typeof d !== "object") return ""
  const o = d as Record<string, unknown>
  const bits = ["permission", "key", "enabled", "delta", "reason", "outcome", "qty", "version", "overrideReason"]
    .filter((k) => o[k] !== undefined && o[k] !== null)
    .map((k) => `${k}: ${String(o[k])}`)
  return bits.join(" · ")
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Permissions"
        description="Who may publish offers, override margin warnings, adjust stock and switch features. Separate from order cancellation."
      />
      <div className="space-y-4 px-6 py-4">{children}</div>
    </div>
  )
}
