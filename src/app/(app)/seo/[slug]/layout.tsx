import { Suspense } from "react"

import { SiteNav } from "./site-nav"

/** Every screen for one site gets the same grouped navigation (sections.ts) above its content. */
export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return (
    <>
      <Suspense fallback={null}>
        <SiteNav slug={slug} />
      </Suspense>
      {children}
    </>
  )
}
