import type { CollectionConfig } from 'payload'

import { matchmakingStaff, memberScopedOrStaff, never } from '@/access'

/**
 * Every change to a member's introduction quota, as an append-only log. Designed in ADR-0013.
 *
 * WHY A LOG AND NOT A COUNTER
 *
 * The client's own admin dashboard carries a monthly KPI tile — "4 · Klaim Jaminan 90 Hari
 * (bln ini)" — so refund disputes are expected at a rate worth measuring, against a published
 * promise of "dana kembali 100%". A counter field saying `2` cannot answer which introduction
 * consumed which unit, when, or on whose authority, which is the entire content of that
 * conversation. A counter also races: two matchmakers exchanging contacts at the same moment
 * both read 2 and both write 1. Inserts do not race.
 *
 * `update` and `delete` are refused for EVERYBODY, admins included. An audit log its own
 * custodian can edit is not an audit log. A wrong event is corrected by writing a
 * compensating one, and both stay on the record — staff need to be told this, because it is
 * the visible cost of the guarantee it provides.
 *
 * Remaining quota is `SUM(delta)`, computed in src/lib/membership.ts. There is no total
 * stored anywhere.
 *
 * ERASURE IS UNRESOLVED. A deletion request under UU No. 27/2022 meets a table nobody can
 * delete from. That is design item 5 in docs/product/phase-2-plan.md. What is settled is only
 * that erasure will be a specific, audited operation — never this collection's delete button.
 */
export const EntitlementEvents: CollectionConfig = {
  slug: 'entitlement-events',
  labels: { singular: 'Catatan Jatah', plural: 'Catatan Jatah Perkenalan' },
  access: {
    read: memberScopedOrStaff,
    // Matchmakers append. In practice most events are written by the membership hooks and by
    // Stage 4's introduction flow; a manual entry is the correction path.
    create: matchmakingStaff,
    update: never,
    delete: never,
  },
  defaultSort: '-occurredAt',
  admin: {
    useAsTitle: 'reason',
    defaultColumns: ['member', 'type', 'delta', 'reason', 'occurredAt'],
    group: 'Keanggotaan',
    description:
      'Catatan permanen. Baris yang sudah dibuat tidak dapat diubah atau dihapus — ' +
      'koreksi dilakukan dengan menambah catatan baru yang membatalkannya.',
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'member',
          label: 'Member',
          type: 'relationship',
          relationTo: 'members',
          required: true,
          index: true,
          admin: {
            width: '50%',
            description:
              'Disalin dari keanggotaan agar seluruh riwayat seorang member dapat dibaca ' +
              'dalam satu kueri.',
          },
        },
        {
          name: 'membership',
          label: 'Keanggotaan',
          type: 'relationship',
          relationTo: 'memberships',
          required: true,
          index: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'type',
          label: 'Jenis',
          type: 'select',
          required: true,
          index: true,
          admin: { width: '50%' },
          options: [
            { label: 'Diberikan (paket baru)', value: 'granted' },
            { label: 'Dipindahkan dari paket lama', value: 'carried_over' },
            { label: 'Terpakai (perkenalan)', value: 'consumed' },
            { label: 'Dikembalikan (koreksi)', value: 'returned' },
            { label: 'Hangus (upgrade)', value: 'forfeited' },
            { label: 'Dicabut (admin)', value: 'revoked' },
          ],
        },
        {
          name: 'delta',
          label: 'Perubahan',
          type: 'number',
          required: true,
          admin: {
            width: '50%',
            description:
              'Bertanda. +3 saat paket diberikan, −1 saat satu perkenalan terpakai. ' +
              'Sisa jatah adalah jumlah seluruh baris.',
          },
        },
      ],
    },
    {
      name: 'reason',
      label: 'Alasan',
      type: 'text',
      required: true,
      admin: {
        description:
          'Wajib. Baris tanpa penjelasan tidak berguna dalam sengketa — dan sengketa ' +
          'adalah alasan catatan ini ada.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'actor',
          label: 'Dicatat oleh',
          type: 'relationship',
          relationTo: 'users',
          admin: {
            width: '50%',
            description: 'Kosong bila dicatat otomatis oleh sistem.',
          },
        },
        {
          name: 'occurredAt',
          label: 'Terjadi pada',
          type: 'date',
          required: true,
          defaultValue: () => new Date().toISOString(),
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayAndTime' },
            description:
              'Terpisah dari waktu pencatatan, agar kejadian minggu lalu dapat dicatat ' +
              'dengan tanggal sebenarnya.',
          },
        },
      ],
    },
    {
      name: 'introduction',
      label: 'Perkenalan',
      type: 'relationship',
      relationTo: 'introductions',
      index: true,
      maxDepth: 0,
      /*
       * Which introduction spent this unit (ADR-0015). Reserved by a comment here since
       * Stage 3 and filled in by Stage 4.
       *
       * It is not decoration. "Sisa jatah 2 dari 3" is only defensible if each missing unit
       * names the introduction that consumed it, and the exchange routine uses this field as
       * its idempotency key — one `consumed` row per introduction, so a retried request
       * cannot charge a member twice.
       *
       * Empty on rows that have nothing to do with an introduction: a package grant, a
       * carry-over at upgrade, an admin correction.
       */
      admin: {
        description: 'Terisi hanya pada baris "Terpakai" — perkenalan yang memakai jatah ini.',
      },
    },
  ],
}
