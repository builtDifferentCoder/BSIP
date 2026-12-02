type LogoutCleanup = () => void | Promise<void>;

const cleanup = new Set<LogoutCleanup>();
let pending: Promise<void> | undefined;

export function registerLogoutCleanup(callback: LogoutCleanup) {
  cleanup.add(callback);
  return () => { cleanup.delete(callback); };
}

export function logout() {
  if (pending) return pending;
  pending = (async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error('Could not log out. Try again.');
    await Promise.allSettled([...cleanup].map(async (callback) => callback()));
    window.location.replace(new URL('/login', window.location.origin));
  })().finally(() => { pending = undefined; });
  return pending;
}
