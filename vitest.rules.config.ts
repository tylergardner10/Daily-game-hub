import { defineConfig } from 'vitest/config';

// Firestore security rules tests. They need the Firestore emulator (and Java),
// so they run through `npm run test:rules`, which starts the emulator first.
export default defineConfig({
  test: {
    include: ['tests/rules/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20000,
    fileParallelism: false,
  },
});
