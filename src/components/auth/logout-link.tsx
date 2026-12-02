'use client';

import { useState } from 'react';
import { logout } from '@/features/auth/logout';

export function LogoutLink({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleLogout() {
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
