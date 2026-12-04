import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { site } from '@/config/site';
import { AdminNavigation, AdminLogout } from '@/features/admin/AdminNavigation';
import { adminLoginPath } from '@/features/admin/auth';
import { Result } from '@/components/ui';
import { getAdminSession } from '@/server/admin-auth/session';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get('x-basip-admin-page') ?? '/admin';
  const admin = await getAdminSession();
  if (pathname === '/admin/login' && admin) redirect('/admin');
  if (pathname !== '/admin/login' && !admin) redirect(adminLoginPath(pathname));

  return <>
    <header>
      <div className="header-strip">
        {admin && <div className="header-session">{admin.email} <AdminLogout /></div>}
        <div className="gold">{site.agencyName.toUpperCase()}</div>
      </div>
      <h1>Admin Panel</h1>
      <p>{site.organisation} ({site.organisationShort})</p>
    </header>
    <div className="wrap admin-wrap">
      {admin && <AdminNavigation />}
      <main>
        {admin?.mustChange && <Result tone="warn">You are using the default password. Change it in My account.</Result>}
        {children}
      </main>
      <footer>{site.footerCredit}</footer>
    </div>
  </>;
}
