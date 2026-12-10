import PrintButton from "./[kind]/[id]/print-button"
import { INSERT_KINDS, mobile10, type Kit } from "@/lib/pranajiva/print-kit"

/**
 * The kit as it prints: page 1 is the shipping label (top, cut off along the dashed line) and the
 * customer-facing packing slip (bottom, with the Scan & Pay block when money is due); each insert
 * follows on its own page. The toolbar above the pages is screen-only and never prints.
 *
 * Pure: takes a built kit and an already-rendered QR, touches no database.
 */
export default function KitView({
  kit,
  qrSvg,
  fullSizeQrSvg = null,
  guideQrSvgs = [],
  backHref,
}: {
  kit: Kit
  qrSvg: string | null
  fullSizeQrSvg?: string | null
  guideQrSvgs?: string[]
  backHref: string
}) {
  const { record, settings, payment } = kit
  const r = record.recipient
  const phone10 = mobile10(r.phone)
  const missing = (v: string, what: string) => (v.trim() ? v : <span className="pk-missing">{what} missing</span>)
  const returnLines = [
    settings.returnName,
    settings.returnLine1,
    settings.returnLine2,
    [settings.returnCity, settings.returnState].filter(Boolean).join(", ") + (settings.returnPincode ? ` ${settings.returnPincode}` : ""),
    settings.returnPhone ? `Ph: ${settings.returnPhone}` : "",
  ].filter((l) => l.trim())

  const guides = record.guides ?? []
  /* Two cards to a sheet: a guide is half a page of text, and a hamper can hold four products. */
  const guideSheets: number[][] = []
  for (let i = 0; i < guides.length; i += 2) guideSheets.push(guides.length - i > 1 ? [i, i + 1] : [i])

  const pages = [
    `Shipping label + packing slip${payment ? ` (Scan & Pay ${payment.amountLabel})` : ""}`,
    ...guideSheets.map((sheet) => `How to use: ${sheet.map((i) => guides[i].name).join(" + ")}`),
    ...kit.inserts.map((p) => `${p.why}: “${p.title}”`),
  ]

  return (
    <>
      <div className="pk-toolbar">
        <div className="pk-toolbar-row">
          <h1>
            Print kit · {record.refLabel}
          </h1>
          <a href={backHref} className="pk-btn">
            Back
          </a>
          {!record.blocked && <PrintButton problems={kit.problems.length} />}
        </div>
        {record.blocked && <div className="pk-blocked">{record.blocked}</div>}
        {kit.problems.length > 0 && (
          <ul className="pk-problems">
            {kit.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {!record.blocked && (
          <>
            <ol className="pk-pages">
              {pages.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ol>
            <p className="pk-note">
              Printing or reprinting changes nothing: the order or sample is not marked paid, collected, dispatched or
              delivered, and no new payment request is created. Record a UPI payment through the usual process once it
              is confirmed.
            </p>
          </>
        )}
      </div>

      {!record.blocked && (
        <main>
          <section className="pk-page" aria-label="Page 1: shipping label and packing slip">
            <div className="pk-label">
              <div className="pk-label-head">
                <b>SHIP TO</b>
                <span>{record.refLabel}</span>
              </div>
              <div className="pk-to-name">{missing(r.name, "Name")}</div>
              <div className="pk-to-lines">
                <div>{missing(r.line1, "Street line")}</div>
                {r.line2 && <div>{r.line2}</div>}
                {r.landmark && <div>Near {r.landmark}</div>}
                <div>
                  {missing(r.city, "City")}, {missing(r.state, "State")}
                </div>
              </div>
              <div className="pk-pin">PIN {missing(r.pincode, "Pincode")}</div>
              <div className="pk-phone">
                Mobile: {phone10 ? `${phone10.slice(0, 5)} ${phone10.slice(5)}` : missing(r.phone, "Phone")}
              </div>
              <div className="pk-from">
                <b>FROM / IF UNDELIVERED, RETURN TO</b>
                {returnLines.length ? returnLines.join(" · ") : <span className="pk-missing">Return address not set</span>}
              </div>
            </div>

            <div className="pk-cut">✂ Cut along the line. The part above is the parcel label.</div>

            <div className="pk-slip">
              <div className="pk-slip-head">
                <strong>PranaJiva</strong>
                <span>
                  {record.refLabel} · {record.dateLabel}
                </span>
              </div>
              {/* A name that is really a phone number (older sign-ups) must not print as a greeting. */}
              <p className="pk-for">Packed for {r.name.trim() && !/\d/.test(r.name) ? r.name : "you"}</p>
              <table className="pk-items">
                <thead>
                  <tr>
                    <th>ITEM</th>
                    <th className="pk-qty">QTY</th>
                  </tr>
                </thead>
                <tbody>
                  {record.items.map((i, k) => (
                    <tr key={k}>
                      <td>{i.title}</td>
                      <td className="pk-qty">{i.qty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {payment && (
                <div className="pk-pay">
                  {qrSvg ? (
                    <div className="pk-qr" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                  ) : (
                    <div className="pk-noqr">QR unavailable: UPI payee not set in OPS</div>
                  )}
                  <div className="pk-pay-text">
                    <span>{qrSvg ? "Scan & Pay" : "Amount due"}</span>
                    <span className="pk-pay-amount">{payment.amountLabel}</span>
                    {qrSvg ? (
                      <>
                        <span>
                          Pay to <b>{payment.payeeName}</b>
                        </span>
                        <span>UPI ID: {payment.vpa}</span>
                      </>
                    ) : null}
                    <span>Reference: {payment.refLabel}</span>
                    <small>
                      {qrSvg
                        ? `Scan with any UPI app. ${payment.amountLabel} fills in automatically.`
                        : "The PranaJiva team will share how to pay."}
                    </small>
                  </div>
                </div>
              )}

              {record.fullSize && (
                <div className="pk-pay pk-fullsize">
                  {fullSizeQrSvg && <div className="pk-qr" dangerouslySetInnerHTML={{ __html: fullSizeQrSvg }} />}
                  <div className="pk-pay-text">
                    <span>Liked your sample?</span>
                    <span>
                      Get the full size of <b>{record.fullSize.productName}</b>
                    </span>
                    <small>{record.fullSize.url.replace(/^https:\/\//, "")}</small>
                  </div>
                </div>
              )}

              <div className="pk-slip-foot">Thank you for choosing PranaJiva.</div>
            </div>
          </section>

          {guideSheets.map((sheet, s) => (
            <section key={`g${s}`} className="pk-page pk-guides" aria-label={`Page ${s + 2}: how to use`}>
              {sheet.map((i) => {
                const g = guides[i]
                return (
                  <article key={g.handle} className="pk-guide">
                    <header className="pk-guide-head">
                      <div>
                        <p className="pk-insert-brand">PranaJiva · How to use</p>
                        <h2>{g.name}</h2>
                        {g.insideOf && <p className="pk-guide-inside">Inside your {g.insideOf}</p>}
                      </div>
                      <div className="pk-guide-qr">
                        {guideQrSvgs[i] && <div className="pk-qr" dangerouslySetInnerHTML={{ __html: guideQrSvgs[i] }} />}
                        <small>Scan for the full guide and to order again</small>
                      </div>
                    </header>
                    <ol className="pk-guide-steps">
                      {g.steps.map((st) => (
                        <li key={st}>{st}</li>
                      ))}
                    </ol>
                    {g.when && (
                      <p className="pk-guide-line">
                        <b>When:</b> {g.when}
                      </p>
                    )}
                    {g.cautions.length > 0 && (
                      <div className="pk-guide-line">
                        <b>Before you use it:</b> {g.cautions.join(" ")}
                      </div>
                    )}
                    {g.storage && (
                      <p className="pk-guide-line">
                        <b>Storage:</b> {g.storage}
                      </p>
                    )}
                    <p className="pk-guide-url">{g.url.replace(/^https:\/\//, "").replace(/\?.*$/, "")}</p>
                  </article>
                )
              })}
            </section>
          ))}

          {kit.inserts.map((p, i) => (
            <section
              key={i}
              className={`pk-page pk-insert pk-insert-${p.kind}`}
              aria-label={`Page ${i + 2 + guideSheets.length}: ${INSERT_KINDS[p.kind]}`}
            >
              <p className="pk-insert-brand">PranaJiva</p>
              <h2>{p.title}</h2>
              <div className="pk-insert-body">{p.body}</div>
              <p className="pk-insert-foot">pranajiva.in</p>
            </section>
          ))}
        </main>
      )}
    </>
  )
}
