import 'server-only';
import type { Transaction } from '../db/connection';
import { adminAuditLog } from '../db/schema';

type Action = 'login' | 'admin.create' | 'admin.password_change' | 'applicant.view' | 'voucher.verify' | 'voucher.reject';
type Target = { type: 'admin' | 'applicant' | 'voucher'; id: string };

export async function auditLog(
  tx: Transaction, adminId: string, action: Action, target: Target, meta: Record<string, unknown>, ip: string,
) {
  await tx.insert(adminAuditLog).values({ adminId, action, targetType: target.type, targetId: target.id, meta, ip });
}
