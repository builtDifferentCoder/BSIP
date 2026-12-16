function hostOf(value: string | null) {
  return value && URL.canParse(value) ? new URL(value).host : null;
}

/** A light guard against obvious bots and requests from other sites. Normal refreshes always count. */
export function isCountableVisit(headers: Headers, portalUrl: string) {
  if (/bot|crawler|spider/i.test(headers.get('user-agent') ?? '')) return false;
  const source = hostOf(headers.get('origin') ?? headers.get('referer'));
  return source !== null && (source === headers.get('host') || source === hostOf(portalUrl));
}
