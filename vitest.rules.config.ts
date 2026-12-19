import { defineConfig } from 'vitest/config'

// Security-rules tests. They need the Firestore emulator, so they run through `npm run test:rules`.
export default defineConfig({ test: { include: ['rules/**/*.test.ts'], environment: 'node', testTimeout: 20_000 } })
