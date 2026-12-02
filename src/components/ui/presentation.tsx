import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export function Card({ className, ...props }: ComponentPropsWithoutRef<'section'>) {
  return <section {...props} className={['card', className].filter(Boolean).join(' ')} />;
}

export function Result({ tone, children }: { tone: 'ok' | 'no' | 'warn'; children: ReactNode }) {
  return <div className={`result ${tone}`} role="status">{children}</div>;
}
