import { Card } from '@/components/ui';
import { AdminAuthForm } from '@/features/admin/AdminAuthForm';
import { requireAdmin } from '@/server/admin-auth/session';
import { listAdmins } from '@/server/admin-auth/service';

export default async function AdminsPage() {
  await requireAdmin();
  const admins = await listAdmins();
  return <>
    <Card>
      <h2>Admins</h2>
      <div className="admin-table"><table className="acad">
        <thead><tr>{['Name', 'Email', 'Created by', 'Created at', 'Last login'].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{admins.map((admin) => <tr key={admin.id}>
          <td>{admin.fullName}{admin.isSuper && ' (Super Admin)'}</td><td>{admin.email}</td>
          <td>{admin.createdBy ?? '—'}</td><td>{admin.createdAt.toLocaleDateString('en-PK')}</td>
          <td>{admin.lastLoginAt?.toLocaleString('en-PK') ?? '—'}</td>
        </tr>)}</tbody>
      </table></div>
    </Card>
    <AdminAuthForm mode="admin" />
  </>;
}
