'use client';

import { useEffect, useState } from 'react';
import type { SessionUser } from './types';

type SessionState = {
  user: SessionUser | null;
  status: 'loading' | 'authenticated' | 'unauthenticated' | 'error';
};

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ user: null, status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/auth/me', { signal: controller.signal, cache: 'no-store' });
        if (response.status === 401) {
          if (!controller.signal.aborted) setState({ user: null, status: 'unauthenticated' });
          return;
        }
        if (!response.ok) throw new Error('Could not load the session.');
        const { user } = await response.json() as { user: SessionUser };
        if (!controller.signal.aborted) setState({ user, status: 'authenticated' });
      } catch {
        if (!controller.signal.aborted) setState({ user: null, status: 'error' });
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  return state;
}
