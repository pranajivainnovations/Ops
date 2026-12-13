import type { Finding, Readiness } from "@/lib/pranajiva/readiness"

/**
 * Readiness, advisory only. Nothing here blocks saving or publishing.
 *
 * Three groups, never merged: Google Shopping blockers (from the storefront's feed report), optional
 * improvements (from this record), and unknown or stale evidence. An empty group is shown as empty,
 * and the Google Shopping line says "every size is in the feed" only when a current report says so.
 */
function Group({ title, tone, items, empty, editHref }: { title: string; tone: string; items: Finding[]; empty: string; editHref: string }) {
  return (
    <div>
      <h3 className={`text-[11px] font-bold uppercase tracking-wide ${tone}`}>
        {title} <span className="font-semibold text-slate-400">({items.length})</span>
      </h3>
      {items.length === 0 ? (
        <p className="mt-1 text-[11px] text-slate-400">{empty}</p>
      ) : (
        <ul className="mt-1 space-y-2">
          {items.map((f) => (
            <li key={f.key} className="text-[11px] leading-snug text-slate-700">
              <span>{f.reason}</span>
              {f.variant && <span className="mt-0.5 block font-mono text-[10px] text-slate-500">{f.variant}</span>}
              <span className="mt-0.5 block text-[10px] text-slate-400">
                Fix in:{" "}
                {f.where.anchor ? (
                  <a href={`${editHref}#${f.where.anchor}`} className="text-slate-600 underline underline-offset-2">
                    {f.where.label}
                  </a>
                ) : (
                  f.where.label
                )}{" "}
                · {f.source}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function ReadinessPanel({ readiness, editHref }: { readiness: Readiness; editHref: string }) {
  return (
    <section id="readiness" className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-900">Catalogue checks</h2>
      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
        Advice only — nothing here stops a save or a publish.
      </p>
      <p className={`mt-2 rounded-lg px-3 py-2 text-[11px] ${readiness.feedClear ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-600"}`}>
        {readiness.feedLine}
      </p>
      <div className="mt-3 space-y-4">
        <Group
          editHref={editHref}
          title="To fix: blocks Google Shopping"
          tone="text-rose-700"
          items={readiness.blockers}
          empty={readiness.feedClear ? "None in the current feed report." : "None found. See “Can’t check yet” below."}
        />
        <Group editHref={editHref} title="Could be better" tone="text-amber-700" items={readiness.improvements} empty="None." />
        <Group editHref={editHref} title="Can’t check yet" tone="text-slate-500" items={readiness.unknown} empty="None." />
      </div>
    </section>
  )
}
