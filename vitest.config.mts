import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: [
        'src/features/application/logic/**/*.ts',
        'src/features/application/locked-fields.ts',
      ],
      reporter: ['text'],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 90, perFile: true },
    },
  },
});
