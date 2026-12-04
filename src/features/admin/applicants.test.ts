import { describe, expect, it } from 'vitest';
import { applicantQuery, escapeSearch, receiptChecks } from './applicants';

describe('applicant review rules', () => {
  it('keeps Unverified table-only and orders by oldest receipt', () => {
    expect(applicantQuery.parse({ status: 'unverified', pageSize: '100', view: 'tiles' })).toMatchObject({
      pageSize: 100, view: 'table', sort: 'oldest_receipt',
    });
    expect(applicantQuery.parse({ status: 'unverified', view: 'table' })).toMatchObject({ pageSize: 25, view: 'table' });
    expect(applicantQuery.safeParse({ pageSize: 101 }).success).toBe(false);
    expect(applicantQuery.parse({ q: "' OR 1=1 --" }).q).toBe("' OR 1=1 --");
    expect(escapeSearch('A_%\\')).toBe('%A\\_\\%\\\\%');
  });

  it('compares amounts and issue dates using inclusive boundaries', () => {
    const input = { amount: 1500, paidAmount: 1500, issueDate: '2026-01-02', paidOn: '2026-01-02',
      uploadedAt: 2, now: 86_400_002, uniqueReference: true };
    expect(receiptChecks(input)).toEqual({ amountMatches: true, dateMatches: true, uniqueReference: true, elapsedDays: 1 });
    expect(receiptChecks({ ...input, paidAmount: 1499, paidOn: '2026-01-01' }))
      .toMatchObject({ amountMatches: false, dateMatches: false });
  });
});
