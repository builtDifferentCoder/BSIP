import Link from 'next/link';
import { buttonClass, Card } from '@/components/ui';

export default function NotFound() {
  return (
    <Card>
      <h2>Page not found</h2>
      <p className="hint">Check the address or return to the application home page.</p>
      <Link href="/" className={buttonClass()}>Go to home page</Link>
    </Card>
  );
}
