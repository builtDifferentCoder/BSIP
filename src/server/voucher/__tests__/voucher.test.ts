import { execFileSync } from 'node:child_process';
import { voucherDueDate, voucherSettings } from '@/server/application/settings';
import { afterEach, expect, it, vi } from 'vitest';
import { postKeys } from '@/features/application/data/posts';
import { voucherImportantNote } from '@/features/voucher/presentation';
import { buildVoucherView } from '../build';
import { renderVoucherPdf } from '../pdf';
import { voucherCandidate, voucherFixture } from './fixtures';

vi.mock('server-only', () => ({}));
afterEach(() => vi.unstubAllEnvs());

it('formats the issued voucher using its fee, posts, bank snapshot and candidate details', () => {
  const voucher = voucherFixture({ posts: ['tech-asst-oproom', 'udc', 'driver'] });
  vi.stubEnv('BANK_NAME', 'DEMO Bank');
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
  expect(view.importantNote).toEqual({
    heading: 'IMPORTANT NOTE:',
    points: [
      'Any attempt to submit or upload a fake, forged, altered, or previously used bank deposit slip / online payment receipt against the testing fee voucher shall result in rejection of the application and may lead to criminal and legal proceedings under applicable laws.',
      'All uploaded deposit slips / online payment receipts shall be subject to verification and confirmation directly from the concerned bank before final approval of the submitted applications.',
    ],
  });
  expect(view.importantNote).toBe(voucherImportantNote);
});

it('uses the closing date as the due date and refuses to guess one', () => {
  expect(voucherDueDate({ closingDate: '2026-12-31' })).toBe('2026-12-31');
  expect(() => voucherDueDate({ closingDate: '' })).toThrow(/NEXT_PUBLIC_CLOSING_DATE/);
});

it.each(['UTC', 'Asia/Karachi'])('formats portal dates as Asia/Karachi calendar dates in a %s process', (timezone) => {
  const output = execFileSync(process.execPath, ['--conditions=react-server', '--import', 'tsx', '-e', `
    const { formatPortalDate } = require('./src/server/voucher/build.ts');
    console.log(JSON.stringify(['2026-12-31', new Date('2026-12-31T23:59:59+05:00'), new Date('2026-12-31T00:00:00+05:00')].map(formatPortalDate)));
  `], { encoding: 'utf8', env: { ...process.env, TZ: timezone } });
  expect(JSON.parse(output)).toEqual(['31-Dec-2026', '31-Dec-2026', '31-Dec-2026']);
}, 30_000);

it('renders an A4 PDF with a single page for the complete post catalogue', async () => {
  const voucher = voucherFixture({ posts: [...postKeys], amount: 1500 * postKeys.length });
  const pdf = await renderVoucherPdf(buildVoucherView(voucher, {
    ...voucherCandidate(voucher), fullName: 'A'.repeat(160), fatherName: 'B'.repeat(160),
  }));
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  expect(pdf.length).toBeGreaterThan(5000);
  expect(pdf.toString('latin1')).toContain('/Subtype /Image');
  expect(pdf.toString('latin1')).toMatch(/\/Type \/Pages\s*\/Count 1\b/);
  expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(1);
  const dimensions = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf.toString('latin1'));
  expect(Number(dimensions?.[1])).toBeCloseTo(595.28, 1);
  expect(Number(dimensions?.[2])).toBeCloseTo(841.89, 1);
});

function configureAskariBank() {
  vi.stubEnv('BANK_NAME', 'Askari Bank');
  vi.stubEnv('BANK_ACCOUNT_TITLE', 'Noble Training & Assessment');
  vi.stubEnv('BANK_ACCOUNT_NUMBER', '03110200008013');
  vi.stubEnv('BANK_IBAN', 'PK28ASCM0003110200008013');
  vi.stubEnv('BANK_BRANCH_CODE', '0311');
  vi.stubEnv('BANK_BRANCH', 'DEMO Branch');
}

it('shows the real bank on an unpaid placeholder voucher and keeps the issued fee categories', () => {
  configureAskariBank();
  const { bankSnapshot } = voucherFixture();
  const voucher = voucherFixture({ bankSnapshot: { ...bankSnapshot, feeCategories: ['B1'] } });
  const view = buildVoucherView(voucher, voucherCandidate(voucher));
  expect(voucherSettings().bank.branch).toBe('');
  expect(view.demoBank).toBe(false);
  expect(view.posts[0]?.label).toBe('B1');
  expect(view.voucherNo).toBe(voucher.voucherNo);
  expect(view.bank).toEqual([
    { label: 'Bank name', value: 'Askari Bank' },
    { label: 'Account title', value: 'Noble Training & Assessment' },
    { label: 'Account no.', value: '03110200008013' },
    { label: 'IBAN', value: 'PK28ASCM0003110200008013' },
    { label: 'Branch code', value: '0311' },
  ]);
});

it('keeps the saved bank for receipt vouchers and vouchers with a real payment account', () => {
  configureAskariBank();
  const withReceipt = voucherFixture({ status: 'unverified' });
  expect(buildVoucherView(withReceipt, voucherCandidate(withReceipt)).bank)
    .toContainEqual({ label: 'Bank name', value: 'DEMO Bank' });

  const bankSnapshot = { ...voucherSettings().bank, bankName: 'Previous receiving bank' };
  const issued = voucherFixture({ bankSnapshot });
  expect(buildVoucherView(issued, voucherCandidate(issued)).bank)
    .toContainEqual({ label: 'Bank name', value: 'Previous receiving bank' });
});
