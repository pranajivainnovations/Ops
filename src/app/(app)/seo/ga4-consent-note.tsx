/**
 * What GA4 can and cannot see on a consent-gated site — shown wherever GA4 figures are read.
 *
 * Sprint 7B Phase 2A (8 Dec 2026). The shop loads Google Analytics only after a visitor presses
 * "Accept All". Visitors who decline, ignore the banner or leave first are never counted, so GA4 is
 * a partial sample by design (the owner chose to keep it that way). On 8 Dec all 7 Search Console
 * clicks of 28 Nov – 7 Dec reached the site (server log, status 200) and none appeared in GA4.
 *
 * Coverage = GA4 sessions ÷ validated server visits. It is a measurement-coverage figure, not a
 * cookie-acceptance rate: ad blockers, bounces before the banner and declines all reduce it, and
 * they cannot be told apart.
 */
export function Ga4ConsentNote({ compact = false }: { compact?: boolean }) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
      <p className="font-semibold">GA4 counts only visitors who accepted analytics cookies</p>
      {compact ? (
        <p>
          Organic clicks come from Search Console, not GA4. A low or zero GA4 Organic Search figure does not mean nobody came from Google — compare it with Search Console clicks
          and the server-visit count before drawing conclusions.
        </p>
      ) : (
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>Google Analytics loads only after a visitor presses “Accept All”. People who decline, ignore the banner or leave within a few seconds are never counted.</li>
          <li>
            Use <strong>Search Console clicks</strong> for organic search volume. GA4 shows what the consenting share of visitors did after they arrived (pages, checkout steps,
            sample requests).
          </li>
          <li>
            Coverage (GA4 sessions ÷ validated server visits) is a <strong>measurement-coverage</strong> figure, not a cookie-acceptance rate — ad blockers, early exits and
            declines all lower it and cannot be told apart.
          </li>
          <li>Small numbers swing widely: one consenting visitor can move a page from 0 to 100%. Read GA4 trends over 28 days or more.</li>
          <li>Excluded test orders are removed from OPS order totals; GA4 itself still shows them, because GA4 data cannot be edited.</li>
        </ul>
      )}
    </div>
  )
}
