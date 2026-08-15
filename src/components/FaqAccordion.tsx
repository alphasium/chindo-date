import type { FaqItem } from '@/payload-types'

/**
 * Native <details>/<summary>, as in the mockups.
 *
 * Kept native deliberately: it is keyboard accessible and screen-reader correct with
 * no JavaScript, so the FAQ works before hydration and on a flaky mobile connection.
 * The mockup's `list-style:none` hid the disclosure triangle without replacing it,
 * so an explicit +/- marker is drawn instead.
 */
export function FaqAccordion({ items }: { items: FaqItem[] }) {
  if (items.length === 0) return null

  return (
    <div className="mt-10 divide-y divide-line border-y border-line">
      {items.map((item, index) => (
        <details key={item.id} className="group py-5" open={index === 0}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg text-maroon [&::-webkit-details-marker]:hidden">
            {item.question}
            <span aria-hidden="true" className="shrink-0 text-xl text-gold">
              <span className="group-open:hidden">+</span>
              <span className="hidden group-open:inline">–</span>
            </span>
          </summary>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">{item.answer}</p>
        </details>
      ))}
    </div>
  )
}
