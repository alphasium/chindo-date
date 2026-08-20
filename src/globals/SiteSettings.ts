import type { GlobalConfig } from 'payload'

import { anyone, staff } from '@/access'
import { CATALOG_VISIBILITY, DEFAULT_CATALOG_VISIBILITY } from '@/lib/catalog'

/**
 * Commercial and cross-brand constants that are not page copy.
 *
 * `kciLifetimePrice` lives here rather than in the Chindo Date brand file because it
 * belongs to a sibling product (KCI, Rp250.000 per reference/Prototype_Website_KCI.html)
 * and the client can change it without a deploy. The Bundles pricing check reads it.
 */
export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Pengaturan Situs',
  access: { read: anyone, update: staff },
  fields: [
    {
      name: 'kciLifetimePrice',
      label: 'Harga Keanggotaan KCI Seumur Hidup (Rp)',
      type: 'number',
      required: true,
      defaultValue: 250000,
      min: 0,
      admin: {
        step: 1000,
        description:
          'Dipakai untuk memeriksa apakah harga Paket Gerbang benar-benar lebih hemat ' +
          'daripada membeli KCI dan paket Chindo Date secara terpisah.',
      },
    },
    {
      name: 'catalogVisibility',
      label: 'Katalog Jodoh untuk Pengunjung Umum',
      type: 'select',
      required: true,
      defaultValue: DEFAULT_CATALOG_VISIBILITY,
      options: [
        { label: 'Tampilkan kartu contoh', value: CATALOG_VISIBILITY.publicDemo },
        { label: 'Hanya jumlah member', value: CATALOG_VISIBILITY.teaser },
        { label: 'Tidak tampil sama sekali', value: CATALOG_VISIBILITY.membersOnly },
      ],
      admin: {
        description:
          'Berlaku untuk pengunjung yang belum masuk. Member dengan keanggotaan aktif ' +
          'selalu melihat katalog penuh. Kartu member sungguhan tidak pernah tampil ke ' +
          'publik, apa pun pilihan di sini.',
      },
    },
    {
      name: 'guaranteeTermsUrl',
      label: 'Tautan Syarat Jaminan Rekomendasi',
      type: 'text',
      admin: {
        description:
          'Janji "dana kembali 100% dalam 90 hari" perlu syarat tertulis yang ' +
          'mendefinisikan "sesuai kriteria". Kosongkan sampai teks tersedia — ' +
          'tautan tidak akan ditampilkan.',
      },
    },
  ],
}
