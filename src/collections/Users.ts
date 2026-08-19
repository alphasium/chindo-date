import type { CollectionConfig } from 'payload'

import { adminOnly, hasRole, isStaff, staff } from '@/access'

/**
 * The internal team. Members are NOT here — they have their own collection (ADR-0010).
 *
 * `admin.user` in payload.config.ts names this collection, and Payload allows exactly one
 * collection to log into the admin panel. That is what keeps members out of the CMS: not a
 * role check that has to be right on every request, but the shape of the configuration.
 * `access.admin` below is the second lock, for a staff account that should not have a panel
 * session at all.
 */
export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Staf', plural: 'Staf' },
  auth: {
    /*
     * Every option here is set on purpose rather than inherited. Payload's defaults are
     * reasonable, but a security posture that moves when a dependency updates is not one
     * anybody chose. Values are Payload's own defaults unless noted.
     */
    tokenExpiration: 60 * 60 * 2,
    maxLoginAttempts: 5,
    lockTime: 1000 * 60 * 10,
    forgotPassword: { expiration: 1000 * 60 * 60 },
    cookies: {
      // HTTPS-only in production; plain http on localhost would otherwise never receive
      // the cookie and login would silently fail in development.
      secure: process.env.NODE_ENV === 'production',
      // 'Lax' still sends the cookie on top-level navigation back from an email link,
      // which is how password reset works, while blocking cross-site form posts.
      sameSite: 'Lax',
    },
  },
  access: {
    // Who may open the admin panel at all.
    admin: ({ req }) => hasRole(req.user, 'admin', 'matchmaker'),
    read: staff,
    // Creating and deleting colleagues is an admin act. A matchmaker cannot grant
    // themselves a second account with more rights.
    create: adminOnly,
    delete: adminOnly,
    update: ({ req }) => {
      if (hasRole(req.user, 'admin')) return true
      // Everyone else edits only themselves — and `roles` is separately locked below, so
      // this cannot be used to self-promote.
      if (isStaff(req.user) && req.user?.id != null) return { id: { equals: req.user.id } }
      return false
    },
  },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'roles'],
    group: 'Sistem',
  },
  fields: [
    // Email and password are added by `auth`.
    {
      // Not required: the table already holds accounts created before this field existed,
      // and a NOT NULL column cannot be added to rows that have no value for it. Fill it
      // in from the admin panel.
      name: 'name',
      label: 'Nama',
      type: 'text',
    },
    {
      name: 'roles',
      label: 'Peran',
      type: 'select',
      hasMany: true,
      required: true,
      defaultValue: ['admin'],
      index: true,
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'Matchmaker', value: 'matchmaker' },
      ],
      access: {
        // Only an admin may change roles, including their own. Without this, the
        // self-update rule above would be a self-promotion route.
        update: ({ req }) => hasRole(req.user, 'admin'),
      },
      admin: {
        description:
          'Admin: akses penuh. Matchmaker: mengelola member dan perkenalan. ' +
          'Akun tanpa peran tidak dapat membuka panel admin.',
      },
    },
  ],
}
