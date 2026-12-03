import { adminNext } from '@/features/admin/auth';
import { AdminAuthForm } from '@/features/admin/AdminAuthForm';

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AdminAuthForm mode="login" next={adminNext((await searchParams).next) ?? '/admin'} />;
}
