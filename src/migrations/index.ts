import * as migration_20260813_043735_initial from './20260813_043735_initial';

export const migrations = [
  {
    up: migration_20260813_043735_initial.up,
    down: migration_20260813_043735_initial.down,
    name: '20260813_043735_initial'
  },
];
