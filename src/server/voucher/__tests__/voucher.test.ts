import { afterEach, expect, it, vi } from 'vitest';
import { postKeys } from '@/features/application/data/posts';
import { buildVoucherView } from '../build';
import { renderVoucherPdf } from '../pdf';
import { voucherCandidate, voucherFixture } from './fixtures';

vi.mock('server-only', () => ({}));
afterEach(() => vi.unstubAllEnvs());

it('formats the issued voucher using its fee, posts, bank snapshot and candidate details', () => {
  const voucher = voucherFixture({ posts: ['tech-asst-oproom', 'udc', 'driver'] });
  vi.stubEnv('BANK_NAME', 'New receiving bank');
  vi.stubEnv('BANK_ACCOUNT_NUMBER', '1234567');
  const view = buildVoucherView(voucher, {
    ...voucherCandidate(voucher), postLicenceStreams: { 'tech-asst-oproom': ['B1', 'B2'] },
  }, new Date('2026-12-03T05:00:00Z'));
  expect(view.amountInWords).toBe('Four thousand five hundred rupees only');
  expect(view.candidate).toContainEqual({ label: 'CNIC', value: '12345-1234567-1' });
  expect(view.bank).toContainEqual({ label: 'Bank name', value: 'DEMO Bank' });
  expect(view.bank).toContainEqual({ label: 'Account no.', value: '0000000000' });
  expect(view.details.find(({ label }) => label === 'Issued on')?.value).toMatch(/(?:0?3[- ]Dec|Dec 3)[-, ]+2026/);
  expect(view.posts.map(({ key }) => key)).toEqual(voucher.posts);
  expect(view.posts[0]).toMatchObject({ label: 'Technical Assistant (Operation Room) (BPS-11) — B1, B2', fee: 'Rs. 1,500' });
  expect(view.demoBank).toBe(true);
});

it('renders an A4 PDF with a single page for the complete post catalogue', async () => {
  const voucher = voucherFixture({ posts: [...postKeys], amount: 1500 * postKeys.length });
  const pdf = await renderVoucherPdf(buildVoucherView(voucher, {
    ...voucherCandidate(voucher), fullName: 'A'.repeat(160), fatherName: 'B'.repeat(160),
  }));
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  expect(pdf.length).toBeGreaterThan(5000);
  expect(pdf.toString('latin1')).toMatch(/\/Type \/Pages\s*\/Count 1\b/);
  const dimensions = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf.toString('latin1'));
  expect(Number(dimensions?.[1])).toBeCloseTo(595.28, 1);
  expect(Number(dimensions?.[2])).toBeCloseTo(841.89, 1);
});
