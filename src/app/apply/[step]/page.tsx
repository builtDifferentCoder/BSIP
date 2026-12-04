import { notFound } from 'next/navigation';
import { parseStep } from '@/features/application/steps';

export default async function ApplicationStepPage({ params }: { params: Promise<{ step: string }> }) {
  if (!parseStep((await params).step)) notFound();
  return null;
}
