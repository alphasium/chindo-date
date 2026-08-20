import type { Block } from 'payload'

/**
 * Landing page block definitions.
 *
 * The narrative sections of the page are modelled as reorderable blocks rather than
 * as fixed markup, because the two client mockups disagree about which sections
 * exist and in what order (4 vs 5 steps, 4 vs 6 "why" cards, and the visual mockup
 * has Safety / Stories / Cities / Matchmaking sections the prototype lacks). Blocks
 * let the client settle that themselves without a deploy.
 *
 * Entities that Phase 2 turns into real data — packages, catalog profiles, FAQ,
 * stories — are NOT blocks. They live in collections and their blocks here only
 * carry the surrounding headings.
 */

const kicker: Block['fields'][number] = {
  name: 'kicker',
  label: 'Eyebrow',
  type: 'text',
  admin: { placeholder: 'Kenapa Chindo Date' },
}

const heading: Block['fields'][number] = {
  name: 'heading',
  label: 'Judul',
  type: 'text',
  required: true,
}

export const HeroBlock: Block = {
  slug: 'hero',
  labels: { singular: 'Hero', plural: 'Hero' },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'eyebrowZh',
          label: 'Eyebrow (Hanzi)',
          type: 'text',
          admin: { width: '50%', placeholder: '红线牵姻缘' },
        },
        {
          name: 'eyebrowId',
          label: 'Eyebrow (Indonesia)',
          type: 'text',
          admin: { width: '50%', placeholder: 'Benang Merah Menjalin Jodoh' },
        },
      ],
    },
    heading,
    { name: 'lede', label: 'Paragraf Pembuka', type: 'textarea', required: true },
    {
      type: 'row',
      fields: [
        {
          name: 'primaryCtaLabel',
          label: 'Tombol Utama',
          type: 'text',
          required: true,
          admin: { width: '50%', placeholder: 'Daftar Sekarang' },
        },
        {
          name: 'secondaryCtaLabel',
          label: 'Tombol Sekunder',
          type: 'text',
          admin: { width: '50%', placeholder: 'Lihat Katalog Jodoh' },
        },
      ],
    },
    {
      name: 'trustBadges',
      label: 'Badge Kepercayaan',
      type: 'array',
      maxRows: 6,
      fields: [{ name: 'text', type: 'text', required: true }],
    },
  ],
}

export const StatsBlock: Block = {
  slug: 'stats',
  labels: { singular: 'Statistik', plural: 'Statistik' },
  fields: [
    {
      name: 'verified',
      label: 'Angka sudah dikonfirmasi klien',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description:
          'Angka di mockup ("1.242+ Pendaftar", "100% Kontak Ditukar Atas Persetujuan") ' +
          'belum diverifikasi. Blok ini TIDAK ditampilkan sampai kotak ini dicentang — ' +
          'menerbitkan angka karangan adalah risiko kepercayaan dan hukum konsumen.',
      },
    },
    {
      name: 'items',
      label: 'Statistik',
      type: 'array',
      maxRows: 6,
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'value', label: 'Angka', type: 'text', required: true, admin: { width: '40%' } },
            { name: 'label', label: 'Keterangan', type: 'text', required: true, admin: { width: '60%' } },
          ],
        },
      ],
    },
  ],
}

export const FeatureGridBlock: Block = {
  slug: 'featureGrid',
  labels: { singular: 'Grid Fitur', plural: 'Grid Fitur' },
  fields: [
    kicker,
    heading,
    { name: 'intro', label: 'Pengantar', type: 'textarea' },
    {
      name: 'style',
      label: 'Gaya',
      type: 'select',
      required: true,
      defaultValue: 'rule',
      options: [
        { label: 'Garis atas (bagian "Kenapa")', value: 'rule' },
        { label: 'Kartu berlatar (bagian "Keamanan")', value: 'card' },
      ],
    },
    {
      name: 'cards',
      label: 'Kartu',
      type: 'array',
      minRows: 1,
      fields: [
        { name: 'title', label: 'Judul', type: 'text', required: true },
        { name: 'body', label: 'Isi', type: 'textarea', required: true },
      ],
    },
  ],
}

export const StepsBlock: Block = {
  slug: 'steps',
  labels: { singular: 'Langkah', plural: 'Langkah' },
  fields: [
    kicker,
    heading,
    {
      name: 'steps',
      label: 'Langkah',
      type: 'array',
      minRows: 1,
      admin: {
        description:
          'Mockup tidak sepakat: prototype punya 4 langkah, visual punya 5. Klien memilih.',
      },
      fields: [
        { name: 'title', label: 'Judul', type: 'text', required: true },
        { name: 'body', label: 'Isi', type: 'textarea', required: true },
      ],
    },
  ],
}

export const MatchmakingBlock: Block = {
  slug: 'matchmaking',
  labels: { singular: 'Sistem Matchmaking', plural: 'Sistem Matchmaking' },
  fields: [
    kicker,
    heading,
    { name: 'body', label: 'Isi', type: 'textarea', required: true },
    {
      name: 'criteria',
      label: 'Kriteria Pencocokan',
      type: 'array',
      fields: [{ name: 'text', type: 'text', required: true }],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'exampleScore',
          label: 'Contoh Skor',
          type: 'text',
          admin: { width: '40%', placeholder: '87% Compatible' },
        },
        {
          name: 'exampleBody',
          label: 'Penjelasan Contoh',
          type: 'text',
          admin: { width: '60%' },
        },
      ],
    },
  ],
}

/** Renders the `packages` collection plus the `bundles` collection beneath it. */
export const PackagesBlock: Block = {
  slug: 'packages',
  /*
   * WITHOUT THIS, THE WHOLE GRAPHQL ENDPOINT FAILS TO BUILD.
   *
   * GraphQL type names come from the slug, so this block and the `packages` collection both
   * asked for a type called `Packages` and the schema was rejected outright:
   * "Schema must contain uniquely named types but contains multiple types named Packages".
   * Every GraphQL request returned a 500 — since Phase 1, unnoticed, because nothing
   * queried it until the catalogue access rules had to be proven on that surface too.
   *
   * `interfaceName` rather than the deprecated `graphQL.singularName`, and the slug is
   * deliberately unchanged: `blockType` is stored on every saved landing page, and renaming
   * it would orphan existing content.
   */
  interfaceName: 'PackagesBlock',
  labels: { singular: 'Paket Membership', plural: 'Paket Membership' },
  fields: [
    kicker,
    heading,
    { name: 'intro', label: 'Pengantar', type: 'textarea' },
    {
      name: 'bundleHeading',
      label: 'Judul Paket Gerbang',
      type: 'text',
      admin: { placeholder: 'Belum Anggota KCI? Sekalian Aja — Paket Gerbang' },
    },
    { name: 'bundleBody', label: 'Isi Paket Gerbang', type: 'textarea' },
  ],
}

/** Renders the `catalog-profiles` collection (demo entries only). */
export const CatalogBlock: Block = {
  slug: 'catalog',
  labels: { singular: 'Katalog Jodoh', plural: 'Katalog Jodoh' },
  fields: [
    kicker,
    heading,
    {
      name: 'note',
      label: 'Catatan',
      type: 'textarea',
      required: true,
      defaultValue:
        'Data contoh — profil ditampilkan anonim dengan kode member & siluet untuk menjaga privasi.',
      admin: {
        description:
          'Wajib diisi. Selama profil di katalog masih data contoh, halaman harus ' +
          'menyatakannya secara jelas.',
      },
    },
  ],
}

/** Renders the `success-stories` collection (published + consented only). */
export const StoriesBlock: Block = {
  slug: 'stories',
  labels: { singular: 'Success Stories', plural: 'Success Stories' },
  fields: [kicker, heading, { name: 'intro', label: 'Pengantar', type: 'textarea' }],
}

export const CitiesBlock: Block = {
  slug: 'cities',
  labels: { singular: 'Jangkauan Kota', plural: 'Jangkauan Kota' },
  fields: [
    kicker,
    heading,
    {
      name: 'cities',
      label: 'Kota',
      type: 'array',
      minRows: 1,
      fields: [{ name: 'name', type: 'text', required: true }],
    },
  ],
}

/** Renders the `faq-items` collection. */
export const FaqBlock: Block = {
  slug: 'faq',
  labels: { singular: 'FAQ', plural: 'FAQ' },
  fields: [kicker, heading],
}

export const CtaBlock: Block = {
  slug: 'cta',
  labels: { singular: 'Ajakan Bertindak', plural: 'Ajakan Bertindak' },
  fields: [
    heading,
    { name: 'body', label: 'Isi', type: 'textarea' },
    {
      type: 'row',
      fields: [
        {
          name: 'primaryCtaLabel',
          label: 'Tombol Utama',
          type: 'text',
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'secondaryCtaLabel',
          label: 'Tombol WhatsApp',
          type: 'text',
          admin: { width: '50%' },
        },
      ],
    },
  ],
}

export const landingBlocks: Block[] = [
  HeroBlock,
  StatsBlock,
  FeatureGridBlock,
  StepsBlock,
  MatchmakingBlock,
  PackagesBlock,
  CatalogBlock,
  StoriesBlock,
  CitiesBlock,
  FaqBlock,
  CtaBlock,
]
