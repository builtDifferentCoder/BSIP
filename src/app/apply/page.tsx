import { site } from '@/config/site';
import { Card, Result } from '@/components/ui';
import { applicationMarkup } from '@/features/application/reference.server';
import { ApplicationForm } from './application-form';

export default function ApplyPage() {
  if (!site.applicationsOpen) {
    return <Card><h2>Applications closed</h2><Result tone="warn">Applications are currently closed.</Result></Card>;
  }
  return <ApplicationForm markup={applicationMarkup()} />;
}
