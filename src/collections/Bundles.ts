import { APIError, type CollectionConfig } from 'payload'

import { anyone, staff } from '@/access'
import { formatRupiah } from '@/lib/money'

/**
 * "Paket Gerbang" — KCI lifetime membership bundled with a Chindo Date tier.
 *
 * Source: reference/Chindo_Date_Prototype.html .gerbang
 *
 * A bundle is only worth buying if it costs less than its parts: KCI lifetime
 * membership plus the member price of the packaged tier. That comparison depends on
 * three values an editor can change independently, so it is recomputed by the
 * `beforeChange` hook below on every save and the arithmetic is written to the log
 * whenever a bundle is not below the sum of its parts.
 *
 * It warns rather than blocks: pricing is a commercial decision, and a hard failure
 * would make an existing price unsaveable.
 */
export const Bundles: CollectionConfig = {
  slug: 'bundles',
  labels: { singular: 'Paket Gerbang', plural: 'Paket Gerbang' },
  access: { read: anyone, create: staff, update: staff, delete: staff },
  defaultSort: 'order',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'package', 'price', 'order'],
    description:
      'Bundel keanggotaan KCI seumur hidup + paket Chindo Date. Harga KCI diatur di ' +
      'Pengaturan Situs.',
  },
  hooks: {
    beforeChange: [
      async ({ data, req, operation }) => {
        /*
         * A bundle is a package plus KCI membership, so it needs the package. Enforced here
         * rather than with `required` on the field: that would make the column NOT NULL
         * behind an `ON DELETE SET NULL` foreign key, and deleting the package would fail
         * outright instead of cascading.
         */
        if (operation === 'create' && data.package == null) {
          throw new APIError('[BUNDLES] A bundle needs the Chindo Date package it bundles.', 400)
        }

        // The pricing check below is only meaningful once both sides are known.
        if (typeof data.price !== 'number' || !data.package) return data

        try {
          const settings = await req.payload.findGlobal({ slug: 'site-settings', depth: 0 })
          const kciPrice = settings?.kciLifetimePrice
          if (typeof kciPrice !== 'number') return data

          const packageId = typeof data.package === 'object' ? data.package.id : data.package
          const pkg = await req.payload.findByID({
            collection: 'packages',
            id: packageId,
            depth: 0,
          })
          if (!pkg || typeof pkg.priceMember !== 'number') return data

          const separateTotal = kciPrice + pkg.priceMember
          if (data.price >= separateTotal) {
            req.payload.logger.warn(
              `[BUNDLES][WARN] Bundle "${data.name ?? data.slug ?? packageId}" (${operation}) ` +
                `is priced at ${formatRupiah(data.price)}, which is NOT cheaper than buying ` +
                `separately: KCI lifetime ${formatRupiah(kciPrice)} + ${pkg.namePinyin} member ` +
                `price ${formatRupiah(pkg.priceMember)} = ${formatRupiah(separateTotal)} ` +
                `(bundle costs ${formatRupiah(data.price - separateTotal)} more). ` +
                `Review the price before publishing.`,
            )
          }
        } catch (err) {
          // Never block a save because the advisory check itself failed — but do not
          // swallow it silently either, or a broken check looks like a passing one.
          req.payload.logger.error(
            `[BUNDLES][ERROR] Bundle pricing sanity check failed for ` +
              `"${data.name ?? data.slug}": ${err instanceof Error ? err.message : String(err)}`,
          )
        }

        return data
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          label: 'Nama',
          type: 'text',
          required: true,
          admin: { width: '50%', placeholder: 'Gerbang Hóngxiàn' },
        },
        {
          name: 'slug',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          admin: { width: '50%', placeholder: 'gerbang-hongxian' },
        },
      ],
    },
    {
      name: 'package',
      label: 'Paket Chindo Date',
      type: 'relationship',
      relationTo: 'packages',
      // Not `required`: a NOT NULL column behind an `ON DELETE SET NULL` foreign key makes
      // deleting the package fail outright rather than cascade. Enforced in the hook below.
      admin: { description: 'Paket yang dibundel dengan keanggotaan KCI seumur hidup.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'price',
          label: 'Harga Bundel (Rp)',
          type: 'number',
          required: true,
          min: 0,
          admin: {
            width: '50%',
            step: 1000,
            description:
              'Harus lebih murah dari (harga KCI + harga member paket) agar klaim ' +
              '"lebih hemat" benar. Peringatan dicatat di log bila tidak.',
          },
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
