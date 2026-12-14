type DatabaseErrorFields = { code: string; table?: unknown; constraint?: unknown; message?: unknown };

function isDatabaseError(value: unknown): value is DatabaseErrorFields {
  return typeof value === 'object' && value !== null
    && typeof (value as { code?: unknown }).code === 'string'
    && /^[0-9A-Z]{5}$/.test((value as { code: string }).code);
}

/**
 * Describes a failed query for server logs without personal data.
 * Drizzle wraps driver errors in a message that includes the query parameters, so only the
 * innermost Postgres error is read, and never its `detail`, which can quote row values.
 */
export function databaseErrorSummary(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (isDatabaseError(current)) {
      const parts = ['code=' + current.code];
      if (typeof current.table === 'string' && current.table) parts.push('table=' + current.table);
      if (typeof current.constraint === 'string' && current.constraint) parts.push('constraint=' + current.constraint);
      if (typeof current.message === 'string') {
        // Some messages quote the rejected input, e.g. `invalid input syntax for type uuid: "…"`.
        const message = current.message.replace(/: "[\s\S]*"$/, ': [value]').replace(/\d{7,}/g, '[digits]');
        parts.push('message=' + message.slice(0, 200));
      }
      return parts.join(' ');
    }
    current = (current as { cause?: unknown }).cause;
  }
  return 'non-database error: ' + (error instanceof Error ? error.name : typeof error);
}
