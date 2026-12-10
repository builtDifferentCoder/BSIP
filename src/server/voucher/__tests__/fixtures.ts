import type { Voucher } from '../../db/schema';

const issueDate = new Date('2026-12-02T20:30:00Z');

export function voucherFixture(extra: Partial<Voucher> = {}): Voucher {
  return {
    id: '82cd04f1-762f-40b0-89b6-e0aa423f39e0',
    voucherNo: 'TEST-2026-000042',
    applicationId: 'c7aefb74-8a8f-4ee2-9388-59db1fd05d5b',
    userId: '9b233f1b-53fb-4497-aa73-87d4030dd4d6',
    status: 'pending',
    amount: 4500,
    feePerPost: 1500,
    posts: ['tech-supt', 'udc', 'driver'],
    bankSnapshot: {
      bankName: 'DEMO Bank', accountTitle: 'DEMO BASIP Recruitment', accountNumber: '0000000000',
      iban: 'PK00DEMO0000000000000000', branch: 'DEMO Branch', branchCode: '0000',
    },
    issuedAt: issueDate, dueDate: '2026-12-17', createdAt: issueDate, updatedAt: issueDate,
    receiptKey: null, receiptContentType: null, receiptFilename: null, receiptBytes: null, storageLegacy: false, transactionRef: null, paidAmount: null,
    paidOn: null, paymentChannel: null, receiptSubmittedAt: null, rejectionReason: null, verifiedAt: null, verifiedBy: null,
    ...extra,
  };
}

export function voucherCandidate(voucher = voucherFixture()) {
  return {
    id: voucher.applicationId, fullName: 'Sample Candidate', fatherName: 'Sample Parent',
    cnic: '1234512345671', mobile: '03001234567',
  };
}
