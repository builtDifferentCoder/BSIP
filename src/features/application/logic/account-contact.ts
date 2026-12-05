export type AccountContact = { mobile: string | null; email: string };

export function withAccountContact<T extends Record<string, unknown>>(values: T, account: AccountContact): T {
  const personal = values.personal;
  if (personal !== undefined && (!personal || typeof personal !== 'object' || Array.isArray(personal))) return values;
  const fields = (personal ?? {}) as Record<string, unknown>;
  const empty = (value: unknown) => value === undefined || (typeof value === 'string' && !value.trim());
  return Object.assign({}, values, {
    personal: {
      ...fields,
      mobile: empty(fields.mobile) ? account.mobile ?? undefined : fields.mobile,
      email: empty(fields.email) ? account.email : fields.email,
    },
  });
}
