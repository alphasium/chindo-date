import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/int/**/*.int.spec.ts'],
    /*
     * One file at a time. These are integration tests against ONE shared Postgres database —
     * they create and delete real rows in the same tables. Run in parallel they interfere
     * with each other: two files creating members at the same moment both read the same
     * highest member code and the second insert is rejected by the unique index, failing a
     * test that has nothing to do with member codes.
     *
     * This is a test-isolation fix, not a workaround for the application. The code-assignment
     * race is real and documented in src/collections/Members.ts, where the unique index is
     * deliberately the guard — staff create members one at a time, and a rejected insert is
     * a retry, not a duplicate identifier. Serialising here stops the suite reporting that
     * known behaviour as a random failure somewhere unrelated.
     */
    fileParallelism: false,
  },
})
