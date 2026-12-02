export function safeNext(value: string | null | undefined) {
  if (!value || !value.startsWith('/') || value.includes('\\')
      || [...value].some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127)) return null;
  const base = 'https://basip.invalid';
  try {
    const target = new URL(value, base);
    const decoded = decodeURIComponent(target.pathname);
    if (target.origin !== base || decoded.startsWith('//') || decoded.includes('\\')
        || /^\/(?:login|signup|api)(?:\/|$)/i.test(decoded)) return null;
    return target.pathname + target.search + target.hash;
  } catch {
    return null;
  }
}

export function loginPath(next: string) {
  const target = safeNext(next);
  return target ? '/login?' + new URLSearchParams({ next: target }) : '/login';
}
