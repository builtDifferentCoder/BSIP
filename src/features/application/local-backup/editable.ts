import type { DraftValues } from '../schema/draft';

export function editableValues(values: DraftValues): DraftValues {
  const personal = values.personal;
  const technical = values.technical;
  return {
    ...(personal && { personal: {
      passportNumber: personal.passportNumber, mobile: personal.mobile, email: personal.email, address: personal.address,
    } }),
    documents: values.documents,
    testCenter: values.testCenter,
    academics: values.academics?.length ? [{}, ...values.academics.slice(1)] : undefined,
    ...(technical && { technical: {
      trainingInstitute: technical.trainingInstitute, supervisor: technical.supervisor,
      trainingFrom: technical.trainingFrom, trainingTo: technical.trainingTo,
    } }),
    techExperience: values.techExperience,
    atc: values.atc,
    investigationExperience: values.investigationExperience,
    courses: values.courses,
    additionalInformation: values.additionalInformation,
    office: values.office,
    experience: values.experience,
  };
}

export function restoreEditable(saved: DraftValues, backup: DraftValues): DraftValues {
  function defined<T extends object>(value: T | undefined) {
    return Object.fromEntries(Object.entries(value ?? {}).filter(([, entry]) => entry !== undefined)) as Partial<T>;
  }

  return {
    ...saved, ...defined(backup),
    personal: { ...saved.personal, ...defined(backup.personal) },
    ...(backup.technical && { technical: { ...saved.technical, ...defined(backup.technical) } }),
    ...(backup.academics && { academics: [saved.academics?.[0] ?? {}, ...backup.academics.slice(1)] }),
  };
}

export function submittedPatch(values: DraftValues) {
  const patch = editableValues(values);
  // The API replaces arrays as a whole. Send the unchanged locked first row with editable rows.
  if (values.academics?.length) patch.academics = values.academics;
  return patch;
}
