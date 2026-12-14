/** Reasons staff can give for permanently deleting an applicant, in the order the dialog lists them. */
export const deleteReasons = {
  FEE_NOT_PAID: 'Testing fee not paid',
  FEE_NOT_VERIFIED: 'Testing fee not verified from bank',
  FAKE_SLIP: 'Fake banking slip',
  OTHER: 'Other',
} as const;

export type DeleteReasonCode = keyof typeof deleteReasons;
export const deleteReasonCodes = Object.keys(deleteReasons) as [DeleteReasonCode, ...DeleteReasonCode[]];
export const otherReasonMinLength = 10;
export const otherReasonMaxLength = 500;

/** The reason recorded in the audit log: the option label, or "Other: …" with the staff member's text. */
export function deleteReasonLabel(reasonCode: DeleteReasonCode, reasonText?: string) {
  return reasonCode === 'OTHER' ? deleteReasons.OTHER + ': ' + (reasonText ?? '') : deleteReasons[reasonCode];
}
