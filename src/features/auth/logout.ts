import { clearAllApplicationBackups } from '@/features/application/local-backup/storage';

type LogoutCleanup = () => void | Promise<void>;

const cleanup = new Set<LogoutCleanup>();
let pending: Promise<void> | undefined;
let guard: ((trigger: HTMLElement) => boolean) | undefined;

export function registerLogoutCleanup(callback: LogoutCleanup) {
  cleanup.add(callback);
  return () => { cleanup.delete(callback); };
}

export function registerLogoutGuard(callback: (trigger: HTMLElement) => boolean) {
  guard = callback;
  return () => { if (guard === callback) guard = undefined; };
}

export function openLogoutGuard(trigger: HTMLElement) {
  return guard?.(trigger) ?? false;
}

export async function finishLogout(broadcast: boolean) {
  await Promise.allSettled([...cleanup].map(async (callback) => callback()));
  await clearAllApplicationBackups().catch(() => {});
  if (broadcast) {
    const channel = new BroadcastChannel('basip-auth');
    channel.postMessage('logout');
    channel.close();
  }
  window.location.replace('/login');
}

export function logout() {
  if (pending) return pending;
  pending = (async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error('Could not log out. Try again.');
    await finishLogout(true);
  })().finally(() => { pending = undefined; });
  return pending;
}
