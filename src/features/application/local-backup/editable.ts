import type { DraftValues } from '../schema/draft';

// The editable fields presented in Prompt F. Card 3 can extend this snapshot.
export function editableValues(values: DraftValues): DraftValues {
  const personal = values.personal;
  return {
    ...(personal && { personal: {
      passportNumber: personal.passportNumber, mobile: personal.mobile, email: personal.email, address: personal.address,
    } }),
    documents: values.documents,
    testCenter: values.testCenter,
  };
}

export function restoreEditable(saved: DraftValues, backup: DraftValues): DraftValues {
  return { ...saved, ...backup, personal: { ...saved.personal, ...backup.personal } };
}
