'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * A list that scrolls inside its card when it is taller than its cap (small
 * screens, touch). The wrapper shows a soft fade and a short hint while more
 * rows are below, and both hide at the bottom. When nothing overflows (wide
 * screens) it renders as a plain block with no hint.
 */
export const ScrollHint = ({ label, hint, children }: { label: string; hint: string; children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setMore(el.scrollHeight - el.clientHeight > 2 && el.scrollTop + el.clientHeight < el.scrollHeight - 2)
    update()
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return (
    <div className="scroll-wrap" data-more={more ? 'true' : 'false'}>
      <div ref={ref} className="scroll-box" tabIndex={0} role="region" aria-label={label}>
        {children}
      </div>
      <p className="scroll-hint" aria-hidden="true">
        {hint}
      </p>
    </div>
  )
}
