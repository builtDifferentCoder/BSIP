import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { site } from '@/config/site';
import { Styleguide } from './styleguide';

export const metadata: Metadata = { title: 'Style guide', robots: { index: false, follow: false } };

export default function StyleguidePage() {
  if (!site.styleguideEnabled) notFound();

  return <Styleguide />;
}
