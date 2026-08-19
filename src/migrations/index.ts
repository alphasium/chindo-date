import * as migration_20260813_043735_initial from './20260813_043735_initial';
import * as migration_20260819_143028_members_and_staff_roles from './20260819_143028_members_and_staff_roles';
import * as migration_20260819_170903_memberships_and_entitlement_events from './20260819_170903_memberships_and_entitlement_events';

export const migrations = [
  {
    up: migration_20260813_043735_initial.up,
    down: migration_20260813_043735_initial.down,
    name: '20260813_043735_initial',
  },
  {
    up: migration_20260819_143028_members_and_staff_roles.up,
    down: migration_20260819_143028_members_and_staff_roles.down,
    name: '20260819_143028_members_and_staff_roles',
  },
  {
    up: migration_20260819_170903_memberships_and_entitlement_events.up,
    down: migration_20260819_170903_memberships_and_entitlement_events.down,
    name: '20260819_170903_memberships_and_entitlement_events'
  },
];
