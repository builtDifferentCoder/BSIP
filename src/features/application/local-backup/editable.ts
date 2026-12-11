import type { DraftValues } from '../schema/draft';

export function editableValues(values: DraftValues, savedAcademicCount = 0): DraftValues {
  const personal = values.personal;
  return {
    ...(personal && { personal: {
      passportNumber: personal.passportNumber, mobile: personal.mobile, email: personal.email, address: personal.address,
    } }),
    documents: values.documents,
    testCenter: values.testCenter,
    academics: values.academics && [
      ...Array.from({ length: savedAcademicCount }, () => ({})), ...values.academics.slice(savedAcademicCount),
    ],
    techExperience: values.techExperience,
    atc: values.atc,
    investigationExperience: values.investigationExperience,
    courses: values.courses,
    additionalInformation: values.additionalInformation,
    office: values.office,
    experience: values.experience,
  };
}

export function restoreEditable(saved: DraftValues, backup: DraftValues, backupAcademicCount = saved.academics?.length ?? 0): DraftValues {
  function defined<T extends object>(value: T | undefined) {
    return Object.fromEntries(Object.entries(value ?? {}).filter(([, entry]) => entry !== undefined)) as Partial<T>;
  }

  return {
    ...saved, ...defined(backup),
    personal: { ...saved.personal, ...defined(backup.personal) },
    technical: saved.technical,
    ...(backup.academics && { academics: [...(saved.academics ?? []), ...backup.academics.slice(backupAcademicCount)] }),
  };
}

export function submittedPatch(values: DraftValues) {
  const patch = editableValues(values);
  return { ...patch, documents: values.documents && { bundle: values.documents.bundle ?? null } };
}
