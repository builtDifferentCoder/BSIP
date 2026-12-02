export function blockedPostLicence(categories: readonly (string | undefined)[]) {
  const hasB1 = categories.includes('B1');
  const hasB2 = categories.includes('B2');
  if (hasB1 && hasB2) return 'conflict';
  if (hasB1) return 'B2';
  if (hasB2) return 'B1';
  return null;
}
