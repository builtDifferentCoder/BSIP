import { redirect } from 'next/navigation';
import { z } from 'zod';
import { adminLoginPath } from '@/features/admin/auth';
import { applicantQuery } from '@/features/admin/applicants';
import { ApplicantsPage } from '@/features/admin/ApplicantsPage';
import { getAdminSession } from '@/server/admin-auth/session';
import { listApplicants } from '@/server/admin/applicants';

export default async function AdminApplicants({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const ordered = Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  const admin = await getAdminSession();
  if (!admin) redirect(adminLoginPath('/admin/applicants?' + new URLSearchParams(ordered)));
  const parsed = applicantQuery.safeParse(ordered);
  const query = parsed.success ? parsed.data : applicantQuery.parse({});
  const { db } = await import('@/server/db/client');
  const initial = await listApplicants(db, query);
  const data = query.page > initial.pages ? await listApplicants(db, { ...query, page: initial.pages }) : initial;
  return <ApplicantsPage isSuper={admin.isSuper} data={data} query={{ ...query, page: data.page }}
    id={z.uuid().safeParse(ordered.id).data ?? null} invalidFilter={!parsed.success} />;
}
