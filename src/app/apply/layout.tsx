import { site } from '@/config/site';
import { Card, Result } from '@/components/ui';
import { applicationSettings } from '@/server/application/settings';
import { requirePageUser } from '@/server/auth/session';
import { ApplicationForm } from './application-form';

export default async function ApplyLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser('/apply');
  if (!site.applicationsOpen) {
    return <Card><h2>Applications closed</h2><Result tone="warn">Applications are currently closed.</Result></Card>;
  }
  return <><ApplicationForm userId={user.id} accountCnic={user.cnic} accountEmail={user.email} accountMobile={user.mobile} config={applicationSettings()} />{children}</>;
}
