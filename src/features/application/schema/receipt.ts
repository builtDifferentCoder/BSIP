import { z } from 'zod';
import type { FilePolicy } from '../config';
import { isoDate } from './common';
import { fileRefSchema } from './file-ref';

export const paymentChannels = ['Bank branch', 'Online banking', 'JazzCash', 'EasyPaisa', 'Other'] as const;

export type ReceiptConfig = FilePolicy & { today: string; issuedOn: string; voucherAmount: number };

export function receiptSchema(config: ReceiptConfig) {
  return z.strictObject({
    transactionRef: z.string().trim().min(4).max(40)
      .regex(/^[A-Za-z0-9-]+$/, 'Use only letters, digits and hyphens.'),
    paidAmount: z.union([z.number(), z.string().trim().min(1)]).pipe(z.coerce.number<string | number>().int()
      .min(config.voucherAmount, 'Enter an amount at least as large as the voucher amount.')
      .max(2_147_483_647, 'Enter an amount within the supported limit.')),
    paidOn: z.string().trim().pipe(isoDate).refine((value) => value >= config.issuedOn && value <= config.today,
      'Enter a payment date from voucher issue through today.'),
    paymentChannel: z.string().trim().pipe(z.enum(paymentChannels)),
    receipt: fileRefSchema(config, ['jpg', 'jpeg', 'png', 'pdf']),
  });
}
