import { publicEnv } from '@/lib/env';
import { allTestCentres, testCentreProvinces } from './data/test-centres';

export const testCentres = allTestCentres.filter(({ province }) =>
  publicEnv.NEXT_PUBLIC_TEST_CENTRE_PROVINCES.includes(province));
export const testCenters = testCentres.map(({ id }) => id);

export const testCentreGroups = testCentreProvinces.flatMap((province) => {
  const choices = testCentres.filter((centre) => centre.province === province);
  return choices.length ? [{ province, choices }] : [];
});

export function testCentreLabel(id: string) {
  return allTestCentres.find((centre) => centre.id === id)?.label ?? id;
}

export function testCentreChoices(saved?: string) {
  return saved && !testCenters.includes(saved) ? [...testCenters, saved] : testCenters;
}
