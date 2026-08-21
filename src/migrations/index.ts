import * as migration_20260813_043735_initial from './20260813_043735_initial';
import * as migration_20260819_143028_members_and_staff_roles from './20260819_143028_members_and_staff_roles';
import * as migration_20260819_170903_memberships_and_entitlement_events from './20260819_170903_memberships_and_entitlement_events';
import * as migration_20260820_152705_catalog_card_link from './20260820_152705_catalog_card_link';
import * as migration_20260820_152719_catalog_drop_stored_age from './20260820_152719_catalog_drop_stored_age';
import * as migration_20260820_184324_introductions from './20260820_184324_introductions';
import * as migration_20260821_065308_member_deletion from './20260821_065308_member_deletion';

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
    name: '20260819_170903_memberships_and_entitlement_events',
  },
  {
    up: migration_20260820_152705_catalog_card_link.up,
    down: migration_20260820_152705_catalog_card_link.down,
    name: '20260820_152705_catalog_card_link',
  },
  {
    up: migration_20260820_152719_catalog_drop_stored_age.up,
    down: migration_20260820_152719_catalog_drop_stored_age.down,
    name: '20260820_152719_catalog_drop_stored_age',
  },
  {
    up: migration_20260820_184324_introductions.up,
    down: migration_20260820_184324_introductions.down,
    name: '20260820_184324_introductions',
  },
  {
    up: migration_20260821_065308_member_deletion.up,
    down: migration_20260821_065308_member_deletion.down,
    name: '20260821_065308_member_deletion'
  },
];
