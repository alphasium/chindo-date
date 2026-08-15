import type { CollectionConfig } from 'payload'

import { anyone, authenticated } from '@/access'

/**
 * Chindo Date membership tiers.
 *
 * Phase 1 only renders these. They are modelled as real commercial entities rather
 * than as CMS copy because Phase 2 computes entitlements from exactly these fields:
 * `durationMonths` sets the expiry date, `introductionQuota` backs the mockup's
 * "Sisa Jatah Perkenalan 2 dari 3", and `guaranteeDays` backs "Jaminan Match 90 Hari
 * — 54 hari tersisa". Getting them in now means Phase 2 reads the same rows instead
 * of migrating marketing copy into a schema.
 *
 * Source: reference/Chindo_Date_Prototype.html #paket and
 *         reference/chindo-date-visual.html membership section (prices agree).
 */
export const Packages: CollectionConfig = {
  slug: 'packages',
  labels: { singular: 'Paket', plural: 'Paket Membership' },
  access: { read: anyone, create: authenticated, update: authenticated, delete: authenticated },
  defaultSort: 'order',
  admin: {
    useAsTitle: 'namePinyin',
    defaultColumns: ['namePinyin', 'tier', 'durationMonths', 'priceMember', 'recommended'],
    description:
      'Tingkatan membership Chindo Date. Harga dalam rupiah penuh (498000, bukan 498).',
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'nameZh',
          label: 'Nama (Hanzi)',
          type: 'text',
          required: true,
          admin: { width: '25%', placeholder: '红线' },
        },
        {
          name: 'namePinyin',
          label: 'Nama (Pinyin)',
          type: 'text',
          required: true,
          admin: { width: '25%', placeholder: 'Hóngxiàn' },
        },
        {
          name: 'tier',
          label: 'Label Tingkat',
          type: 'text',
          required: true,
          admin: { width: '25%', placeholder: 'Reguler' },
        },
        {
          name: 'slug',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          admin: { width: '25%', placeholder: 'hongxian' },
        },
      ],
    },
    {
      name: 'tagline',
      label: 'Deskripsi Singkat',
      type: 'text',
      admin: { placeholder: 'Benang merah jodoh — pilihan paling seimbang.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'durationMonths',
          label: 'Durasi (bulan)',
          type: 'number',
          required: true,
          min: 1,
          admin: {
            width: '33%',
            description: 'Menentukan tanggal berakhir membership di Fase 2.',
          },
        },
        {
          name: 'priceMember',
          label: 'Harga Member KCI (Rp)',
          type: 'number',
          required: true,
          min: 0,
          admin: { width: '33%', step: 1000 },
        },
        {
          name: 'priceNonMember',
          label: 'Harga Non-Member (Rp)',
          type: 'number',
          required: true,
          min: 0,
          admin: { width: '33%', step: 1000 },
        },
      ],
    },
    {
      name: 'savingsLabel',
      label: 'Label Penghematan',
      type: 'text',
      admin: {
        placeholder: 'Hemat 16%',
        description:
          'Teks pemasaran bebas. Catatan: angka di mockup tidak seluruhnya cocok dengan ' +
          'harga. Terhadap tarif bulanan Chūjiàn (Rp98rb/bln), penghematan sebenarnya ' +
          'adalah 5% (Yuán), 15% (Hóngxiàn), 32% (Shuāngxǐ) — mockup menulis 8/16/33%. ' +
          'Mohon konfirmasi sebelum tayang.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'introductionQuota',
          label: 'Jatah Perkenalan',
          type: 'number',
          required: true,
          defaultValue: 0,
          min: 0,
          admin: {
            width: '50%',
            description: 'Jumlah perkenalan terkurasi. 0 = tidak termasuk.',
          },
        },
        {
          name: 'guaranteeDays',
          label: 'Jaminan Rekomendasi (hari)',
          type: 'number',
          required: true,
          defaultValue: 0,
          min: 0,
          admin: {
            width: '50%',
            description:
              '0 = tidak ada jaminan. Chindo Date memakai 90 hari; SMI memakai 60 — ' +
              'pastikan angka ini benar, karena terikat janji pengembalian dana 100%.',
          },
        },
      ],
    },
    {
      name: 'features',
      label: 'Benefit',
      type: 'array',
      minRows: 1,
      labels: { singular: 'Benefit', plural: 'Benefit' },
      fields: [{ name: 'text', type: 'text', required: true }],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'recommended',
          label: 'Paling Direkomendasikan',
          type: 'checkbox',
          defaultValue: false,
          admin: { width: '50%', description: 'Tandai satu paket saja.' },
        },
        {
          name: 'order',
          label: 'Urutan Tampil',
          type: 'number',
          required: true,
          defaultValue: 0,
          admin: { width: '50%' },
        },
      ],
    },
  ],
}
