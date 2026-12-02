import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { site } from '@/config/site';
import { applicationMarkup } from '@/features/application/reference.server';
import { requirePageUser } from '@/server/auth/session';
import { ApplicationForm } from '../apply/application-form';

export const metadata: Metadata = { title: 'Style guide', robots: { index: false, follow: false } };

export default async function StyleguidePage() {
  if (!site.styleguideEnabled) notFound();
  await requirePageUser('/styleguide');
  return <ApplicationForm markup={applicationMarkup()} />;
}
