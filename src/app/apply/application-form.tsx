'use client';

import { useEffect, useRef } from 'react';

export function ApplicationForm({ markup }: { markup: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const formRoot = root.current;
    if (!formRoot) return;
    const script = document.createElement('script');
    script.src = '/apply/form-script';
    formRoot.append(script);
    return () => {
      formRoot.dispatchEvent(new Event('basip-unmount'));
      script.remove();
    };
  }, []);

  return <div ref={root} onSubmit={(event) => event.preventDefault()} dangerouslySetInnerHTML={{ __html: markup }} />;
}
