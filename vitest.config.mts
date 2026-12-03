import { configDefaults, defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    exclude: [...configDefaults.exclude, '**/*.integration.test.ts', 'tests/**', '.tool-cache/**'],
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
