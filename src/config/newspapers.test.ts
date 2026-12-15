import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { newspaperNotices } from './newspapers';

it.each(newspaperNotices)('serves $label ($date) from the public directory', ({ path, downloadName }) => {
  expect(existsSync(join(process.cwd(), 'public', path))).toBe(true);
  expect(downloadName).toMatch(/^BASIP-[A-Za-z0-9-]+\.jpg$/);
});
