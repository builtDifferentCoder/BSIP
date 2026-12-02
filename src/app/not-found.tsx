import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="form-column content-stack">
      <h1>Page not found</h1>
      <p>Check the address or return to the application home page.</p>
      <div className="actions"><Link href="/" className={buttonClass('primary')}>Go to home page</Link></div>
    </div>
  );
}
