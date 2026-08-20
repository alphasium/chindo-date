import type { CatalogProfile } from '@/payload-types'

import { ButtonLink } from '@/components/Button'
import { Silhouette } from '@/components/Brand'
import { getProfileInterestCta } from '@/lib/cta'

const GOAL_LABELS: Record<string, string> = {
  marriage: 'Marriage',
  serious: 'Serious Relationship',
}

export function CatalogCard({ profile }: { profile: CatalogProfile }) {
  return (
    <div className="flex flex-col rounded-sm border border-line bg-white/60 p-5 text-center transition-colors hover:border-gold">
      <div className="mx-auto flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-gold/50 bg-cream-alt">
        <Silhouette className="h-14 w-14 translate-y-1" />
      </div>

      <p className="mt-4 font-display text-maroon">
        {profile.code} · {profile.honorific}
      </p>
      <p className="mt-1 text-[13px] text-ink-soft">
        {/*
          Age is computed on read, never stored (ADR-0014), so it can legitimately be
          absent — a card with no birth date on file. Say so rather than rendering a bare
          "tahun" next to a city.
        */}
        {profile.age != null ? `${profile.age} tahun · ` : ''}
        {profile.city}
        <br />
        {profile.profession}
      </p>
      {profile.relationshipGoal ? (
        <p className="mt-1 text-[13px] text-gold-dark">
          {GOAL_LABELS[profile.relationshipGoal] ?? profile.relationshipGoal}
        </p>
      ) : null}
      {profile.verified ? (
        <p className="mt-3 text-[11px] text-gold-dark">
          <span aria-hidden="true">✓</span> Terverifikasi
        </p>
      ) : null}

      <ButtonLink
        cta={getProfileInterestCta(profile.code)}
        variant="ghost"
        className="mt-4 w-full !px-3 !py-2 text-[13px]"
      />
    </div>
  )
}
