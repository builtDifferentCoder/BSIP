import { describe, expect, it } from 'vitest';
import { publicEnvSchema } from '@/lib/env';
import { allTestCentres } from './test-centres';

describe('test centre catalogue', () => {
  it('lists the 23 divisional headquarters plus Islamabad with unique IDs', () => {
    expect(allTestCentres).toHaveLength(24);
    expect(new Set(allTestCentres.map(({ id }) => id)).size).toBe(allTestCentres.length);
    expect(allTestCentres).toContainEqual({ id: 'saidu-sharif-swat', province: 'Khyber Pakhtunkhwa', label: 'Saidu Sharif (Swat)' });
    expect(allTestCentres).toContainEqual({ id: 'islamabad', province: 'Islamabad (ICT)', label: 'Islamabad' });
    expect(allTestCentres).toContainEqual({ id: 'nawabshah', province: 'Sindh', label: 'Nawabshah' });
  });

  it('defaults to Punjab, Khyber Pakhtunkhwa, Sindh and Islamabad and rejects unknown provinces', () => {
    expect(publicEnvSchema.parse({}).NEXT_PUBLIC_TEST_CENTRE_PROVINCES).toEqual(['Punjab', 'Khyber Pakhtunkhwa', 'Sindh', 'Islamabad (ICT)']);
    expect(publicEnvSchema.safeParse({ NEXT_PUBLIC_TEST_CENTRE_PROVINCES: 'Balochistan' }).success).toBe(false);
  });
});
