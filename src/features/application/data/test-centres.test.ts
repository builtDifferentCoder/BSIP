import { describe, expect, it } from 'vitest';
import { publicEnvSchema } from '@/lib/env';
import { allTestCentres } from './test-centres';
import { districts } from './districts';

describe('test centre catalogue', () => {
  it('has one unique ID per district in Punjab, Sindh and Islamabad', () => {
    expect(allTestCentres).toHaveLength(districts.Punjab.length + districts.Sindh.length + 1);
    expect(new Set(allTestCentres.map(({ id }) => id)).size).toBe(allTestCentres.length);
    expect(allTestCentres).toContainEqual({ id: 'ghotki', province: 'Sindh', city: 'Mirpur Mathelo', label: 'Mirpur Mathelo (Ghotki)' });
  });

  it('accepts only supported provinces in the environment filter', () => {
    expect(publicEnvSchema.parse({ NEXT_PUBLIC_TEST_CENTRE_PROVINCES: 'Punjab, Islamabad (ICT)' })
      .NEXT_PUBLIC_TEST_CENTRE_PROVINCES).toEqual(['Punjab', 'Islamabad (ICT)']);
    expect(publicEnvSchema.safeParse({ NEXT_PUBLIC_TEST_CENTRE_PROVINCES: 'Balochistan' }).success).toBe(false);
  });
});
