'use client';

import { useEffect, useRef, useState } from 'react';
import { visitCountSchema } from '@/features/visits/schema';

const numbers = new Intl.NumberFormat('en-PK');

async function countVisit() {
  try {
    const response = await fetch('/api/visits/home', { method: 'POST', cache: 'no-store' });
    return response.ok ? visitCountSchema.parse(await response.json()).count : null;
  } catch {
    return null;
  }
}

export function VisitCounter() {
  const counted = useRef(false);
  const [count, setCount] = useState<number | null>();

  useEffect(() => {
    // React Strict Mode runs effects twice in development.
    if (counted.current) return;
    counted.current = true;
    void countVisit().then(setCount);
  }, []);

  if (count === null) return null;
  return <p className="landing-visits">Total visits: {count === undefined ? '…' : numbers.format(count)}</p>;
}
