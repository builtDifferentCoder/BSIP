import { describe, expect, it, vi } from 'vitest';

async function configuration(values: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
  return import('./env');
}

describe('portal configuration', () => {
  it.each([undefined, ['Bureau of Aircraft Safety', 'and', 'Investigation Pakistan'].join(' ')])(
    'uses the revised client name for %s',
    async (name) => {
      const { publicEnv } = await configuration({ NEXT_PUBLIC_CLIENT_ORG_NAME: name }).finally(() => vi.unstubAllEnvs());
      expect(publicEnv.NEXT_PUBLIC_CLIENT_ORG_NAME).toBe('Bureau of Aircraft Safety Investigation Pakistan');
    },
  );
  it('rebrands the legacy agency settings from existing deployments', async () => {
    const { publicEnv } = await configuration({
      NEXT_PUBLIC_AGENCY_NAME: 'EXPLORE TALENT TESTING & EXAM AGENCY (ETTA)',
      NEXT_PUBLIC_FOOTER_CREDIT: 'Developed by ETTA — Explore Talent Testing & Exam Agency (Pvt.) Ltd.',
      NEXT_PUBLIC_VOUCHER_PREFIX: '1BILL-ETTA-',
      NEXT_PUBLIC_CONTACT_WEBSITE: 'http://WWW.ETTAPK.COM/',
    }).finally(() => vi.unstubAllEnvs());

    expect(publicEnv.NEXT_PUBLIC_AGENCY_NAME).toBe('Nobel Training and Assessment Services (NTAS)');
    expect(publicEnv.NEXT_PUBLIC_FOOTER_CREDIT).toBe('Developed by Nobel Training and Assessment Services (NTAS)');
    expect(publicEnv.NEXT_PUBLIC_VOUCHER_PREFIX).toBe('1BILL-NTAS-');
    expect(publicEnv.NEXT_PUBLIC_CONTACT_WEBSITE).toBe('https://www.ntas.org.pk');
  });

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

  it.each(['http://localhost:3000', 'http://127.0.0.1:3000'])('allows the local app URL %s', async (url) => {
    const { publicEnv } = await configuration({ NEXT_PUBLIC_APP_URL: url }).finally(() => vi.unstubAllEnvs());
    expect(publicEnv.NEXT_PUBLIC_APP_URL).toBe(url);
  });

  it.each([undefined, 'http://localhost:3000'])('uses the Vercel production domain with local config %s', async (url) => {
    const { publicEnv } = await configuration({
      NEXT_PUBLIC_APP_URL: url,
      NEXT_PUBLIC_VERCEL_ENV: 'production',
      NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: 'portal.example.invalid',
    }).finally(() => vi.unstubAllEnvs());
    expect(publicEnv.NEXT_PUBLIC_APP_URL).toBe('https://portal.example.invalid');
  });

  it.each([
    ['production', 'https://custom.example.invalid'],
    ['preview', 'http://localhost:3000'],
  ])('preserves the explicit %s URL unless it is local in production', async (environment, url) => {
    const { publicEnv } = await configuration({
      NEXT_PUBLIC_APP_URL: url,
      NEXT_PUBLIC_VERCEL_ENV: environment,
      NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: 'portal.example.invalid',
    }).finally(() => vi.unstubAllEnvs());
    expect(publicEnv.NEXT_PUBLIC_APP_URL).toBe(url);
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

  it('requires a separate test branch even when the dev URL uses the pooler', async () => {
    try {
      const { requireDatabaseUrl } = await configuration({
        DATABASE_URL: 'postgresql://fixture@branch-pooler.example.invalid/dev',
        DATABASE_URL_UNPOOLED: undefined,
        DATABASE_URL_TEST: 'postgresql://fixture@branch.example.invalid/other-db',
      });

      expect(() => requireDatabaseUrl('DATABASE_URL_TEST')).toThrow('separate test branch');
      vi.stubEnv('DATABASE_URL_TEST', 'postgresql://fixture@isolated.example.invalid/test');
      expect(requireDatabaseUrl('DATABASE_URL_TEST')).toContain('isolated.example.invalid');
      vi.stubEnv('DATABASE_URL_TEST', undefined);
      expect(() => requireDatabaseUrl('DATABASE_URL_TEST')).toThrow('Set DATABASE_URL_TEST');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
