/**
 * Order and message times, shown in India time with the zone written out.
 *
 * Timestamps are stored in UTC. OPS pages render on the server, and the server runs in UTC, so a bare
 * `toLocaleString()` printed UTC with nothing to say so: order #1094, placed at 18:24 IST, read
 * "12:54 pm". Every order-facing time goes through here instead: zone fixed, and labelled.
 */
const FMT = {
  short: { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" },
  long: { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" },
  seconds: { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" },
} as const

export function ist(at: string | number | Date | null | undefined, style: keyof typeof FMT = "short"): string {
  if (at === null || at === undefined || at === "") return "—"
  const d = at instanceof Date ? at : new Date(at)
  if (Number.isNaN(d.getTime())) return "—"
  return `${d.toLocaleString("en-IN", { ...FMT[style], hour12: true, timeZone: "Asia/Kolkata" })} IST`
}

