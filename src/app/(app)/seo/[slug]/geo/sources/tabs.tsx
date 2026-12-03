import Link from "next/link"

/** The Sources sub-sections (server-safe). */
export function SourcesTabs({ base, active }: { base: string; active: "websites" | "review" | "identity" | "presence" | "content" | "outside" }) {
  const tabs: Array<[typeof active, string, string]> = [
    ["websites", "Cited websites", `${base}/geo/sources`],
    ["review", "Review list", `${base}/geo/sources/review`],
    ["identity", "Identity confusion", `${base}/geo/sources#identity`],
    ["presence", "External presence", `${base}/geo/sources/presence`],
    ["content", "Content", `${base}/geo/sources/content`],
    ["outside", "Outside work", `${base}/geo/sources/outside`],
  ]
  return (
    <nav className="flex flex-wrap gap-2" aria-label="Sources sections">
      {tabs.map(([k, label, href]) => (
        <Link
          key={k}
          href={href}
          className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${k === active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
