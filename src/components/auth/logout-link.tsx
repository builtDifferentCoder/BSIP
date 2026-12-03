'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { finishLogout, logout, openLogoutGuard } from '@/features/auth/logout';

export function LogoutLink({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const channel = new BroadcastChannel('basip-auth');
    channel.onmessage = (event) => { if (event.data === 'logout') void finishLogout(false); };
    return () => channel.close();
  }, []);

  async function handleLogout(event: MouseEvent<HTMLButtonElement>) {
    if (openLogoutGuard(event.currentTarget)) return;
    setBusy(true);
    setError('');
    try {
      await logout();
    } catch {
      setError('Could not log out. Try again.');
      setBusy(false);
    }
  }

  return <>
    <button type="button" className={className} disabled={busy} onClick={handleLogout}>
      {busy ? 'Logging out…' : 'Log out'}
    </button>
    {error && <span role="alert"> {error}</span>}
  </>;
}
