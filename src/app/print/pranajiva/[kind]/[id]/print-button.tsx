"use client"

/** Prints the kit. If anything was flagged, the operator confirms first; nothing is ever written. */
export default function PrintButton({ problems }: { problems: number }) {
  function press() {
    if (
      problems > 0 &&
      !confirm(`${problems} thing${problems === 1 ? "" : "s"} to check before printing (listed at the top). Print anyway?`)
    )
      return
    window.print()
  }
  return (
    <button type="button" onClick={press} className="pk-btn pk-btn-primary">
      Print kit
    </button>
  )
}
