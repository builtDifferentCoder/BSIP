import { describe, expect, it, vi } from 'vitest';

async function configuration(values: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
  return import('./env');
}

describe('portal configuration', () => {
  it('coerces flags and numbers and normalises lists', async () => {
    const { publicEnv } = await configuration({
      NEXT_PUBLIC_USE_MOCK_API: 'true',
      NEXT_PUBLIC_ENABLE_STYLEGUIDE: 'false',
      NEXT_PUBLIC_APPLICATIONS_OPEN: '0',
      NEXT_PUBLIC_FEE_PER_POST: '2400',
      NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES: '.JPG, .pdf, .jpg',
    }).finally(() => vi.unstubAllEnvs());

    expect(publicEnv.NEXT_PUBLIC_APPLICATIONS_OPEN).toBe(false);
    expect(publicEnv.NEXT_PUBLIC_ENABLE_STYLEGUIDE).toBe(false);
    expect(publicEnv.NEXT_PUBLIC_FEE_PER_POST).toBe(2400);
    expect(publicEnv.NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES).toEqual(['.jpg', '.pdf']);
  });

  it('names invalid public settings', async () => {
    try {
      await expect(configuration({
        NEXT_PUBLIC_CLOSING_DATE: '2026-02-30',
        NEXT_PUBLIC_APPLICATIONS_OPEN: 'sometimes',
      })).rejects.toThrow(/NEXT_PUBLIC_CLOSING_DATE[\s\S]*NEXT_PUBLIC_APPLICATIONS_OPEN/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('reports missing private settings when mock mode is off', async () => {
    try {
      const { loadServerEnv } = await configuration({
        NEXT_PUBLIC_USE_MOCK_API: 'false',
        NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: 'test-cloud',
        DATABASE_URL: undefined,
        CLOUDINARY_API_SECRET: undefined,
        JWT_SECRET: undefined,
      });

      expect(loadServerEnv).toThrow(/DATABASE_URL: Required[\s\S]*JWT_SECRET: Required[\s\S]*CLOUDINARY_API_SECRET: Required/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
