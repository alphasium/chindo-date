import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

export const testMember = {
  email: 'e2e-member@chindo-date.local',
  password: 'e2e-member-not-a-secret',
  whatsapp: '628111999001',
  displayName: 'Elin E.',
}

/** Creates the e2e member from scratch, so a previous run cannot make this one pass. */
export async function seedTestMember(): Promise<string> {
  const payload = await getPayload({ config: await config })

  await payload.delete({ collection: 'members', where: { email: { equals: testMember.email } } })

  const created = await payload.create({
    collection: 'members',
    data: {
      email: testMember.email,
      password: testMember.password,
      honorific: 'Ci',
      fullName: 'Elin E2E Testcase',
      displayName: testMember.displayName,
      birthDate: new Date('1994-03-02').toISOString(),
      whatsapp: testMember.whatsapp,
      city: 'Yogyakarta',
      accountStatus: 'active',
      verification: 'terverifikasi',
    },
  })

  return created.code as string
}

export async function cleanupTestMember(): Promise<void> {
  const payload = await getPayload({ config: await config })
  await payload.delete({ collection: 'members', where: { email: { equals: testMember.email } } })
}
