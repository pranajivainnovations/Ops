import "./print-kit.css"

/**
 * Printable pages live outside the (app) group on purpose: no OPS sidebar, header or board badge
 * can end up on paper. Sign-in is still required — the proxy guards every path except /login.
 */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <div className="pk-root">{children}</div>
}
