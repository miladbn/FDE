import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['server/**/*.test.ts', 'src/**/*.test.ts'],
    environment: 'node',
    // Each test file gets its own throwaway in-memory database.
    env: { DB_PATH: ':memory:', ANTHROPIC_API_KEY: '' },
  },
})
