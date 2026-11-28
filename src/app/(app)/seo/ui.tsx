/** Small display pieces shared by the SEO Health screens. Server-safe (no hooks). */

const fmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
})

export const when = (iso: string | null | undefined) => (iso ? fmt.format(new Date(iso)) : "—")

export function Score({ value }: { value: number | null }) {
  const tone =
    value == null ? "bg-slate-100 text-slate-500" : value >= 90 ? "bg-emerald-100 text-emerald-800" : value >= 70 ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"
  return (
    <div className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl ${tone}`} title="Health score out of 100">
      <span className="text-lg font-bold leading-none tabular-nums">{value ?? "—"}</span>
      <span className="text-[9px] font-semibold uppercase tracking-wide">score</span>
    </div>
  )
}

/** Score over the last runs, 0–100 on a fixed scale so two sites compare at a glance. */
export function Sparkline({ values }: { values: number[] }) {
  const w = 240
  const h = 40
  const step = values.length > 1 ? w / (values.length - 1) : w
  const y = (v: number) => h - 2 - (Math.max(0, Math.min(100, v)) / 100) * (h - 4)
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(" ")
  const last = values[values.length - 1]
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-10 w-full" preserveAspectRatio="none" role="img" aria-label={`Score trend, latest ${last}`}>
        <line x1="0" x2={w} y1={y(90)} y2={y(90)} stroke="#e2e8f0" strokeDasharray="3 3" />
        <polyline points={`0,${h} ${pts} ${w},${h}`} fill="#0f172a" fillOpacity="0.05" stroke="none" />
        <polyline points={pts} fill="none" stroke="#0f172a" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <circle cx={(values.length - 1) * step} cy={y(last)} r="2.5" fill="#0f172a" />
      </svg>
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>{values.length} runs ago</span>
        <span>dotted line = 90</span>
      </div>
    </div>
  )
}

export const SEVERITY: Record<string, { label: string; chip: string; dot: string }> = {
  error: { label: "Error", chip: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  warning: { label: "Warning", chip: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  info: { label: "Info", chip: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
}

export const CATEGORY_LABEL: Record<string, string> = {
  indexing: "Indexing",
  sitemap: "Sitemap",
  metadata: "Titles & descriptions",
  "structured-data": "Structured data",
  links: "Links",
  images: "Images",
  feed: "Merchant feed",
  content: "Content",
  speed: "Speed",
  ai: "AI search",
}
