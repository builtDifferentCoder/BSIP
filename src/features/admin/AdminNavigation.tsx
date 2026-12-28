'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

const links = [['/admin', 'Dashboard'], ['/admin/applicants', 'Applicants'],
  ['/admin/reports', 'Reports'], ['/admin/admins', 'Admins'], ['/admin/account', 'My account']] as const;

export function AdminNavigation() {
  const path = usePathname();
  return <nav className="admin-nav" aria-label="Admin navigation">
    {links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}
  </nav>;
}

export function AdminLogout() {
  const router = useRouter();
  const [error, setError] = useState('');
  async function logout() {
    try {
      const response = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!response.ok && response.status !== 401) throw new Error();
      router.replace('/admin/login');
      router.refresh();
    } catch {
      setError('Could not log out. Try again.');
    }
  }
  return <>
    <button type="button" className="header-logout" onClick={() => void logout()}>Log out</button>
    {error && <span role="alert"> {error}</span>}
  </>;
}
