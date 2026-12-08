import type { ApplicationConfig } from '../config';
import type { TechnicalQualificationChoice } from '../logic/derive';
import type { PostKey } from '../data/posts';
import type { DraftValues } from '../schema/draft';
import { contentTypeForExtension, type FileRef } from '../schema/file-ref';

export const config: ApplicationConfig = {
  today: '2026-05-01', ageMin: 18, ageMax: 25, recruitmentYear: 2026,
  feePerPost: 1500, maxUploadBytes: 5 * 1024 * 1024, allowedUploadTypes: ['.jpg', '.jpeg', '.png', '.pdf'],
};

export function fileRef(name = 'certificate', format: 'jpg' | 'jpeg' | 'png' | 'pdf' = 'jpg'): FileRef {
  return {
    key: `basip/example-user/${name}.${format}`, contentType: contentTypeForExtension(format)!,
    bytes: 1024, originalFilename: `${name}.${format}`,
  };
}

export function technicalFixture(qualification: TechnicalQualificationChoice = 'B1') {
  return {
    qualification, trainingInstitute: 'Demo Institute',
    ...(qualification === 'None' ? {} : { certificate: fileRef('training-' + qualification.replace('/', '-')) }),
    ...(qualification === 'Equivalent/Military' || qualification === 'Others' ? { speciality: 'Airframe' } : {}),
  };
}

type Fixture = 'tech' | 'driver' | 'udc-it' | 'tech-driver';

export function applicationFixture(scenario: Fixture = 'tech'): DraftValues {
  const tech = scenario === 'tech' || scenario === 'tech-driver';
  const driver = scenario === 'driver' || scenario === 'tech-driver';
  const posts: PostKey[] = [...(tech ? ['tech-supt' as const] : []), ...(driver ? ['driver' as const] : [])];
  if (scenario === 'udc-it') posts.push('udc', 'it-asst');
  return {
    personal: {
      fullName: 'Candidate Example', fatherName: 'Parent Example', dateOfBirth: '2003-06-10',
      cnic: '1234512345671', mobile: '03001234567', email: 'candidate@example.invalid', gender: 'Female', religion: 'Muslim', disability: 'No', quota: 'Punjab', domicile: 'Lahore',
      address: { permanentAddress: 'House 1', sameAsPermanent: true, tehsil: 'Lahore', city: 'Lahore', province: 'Punjab',
        district: 'Lahore', temporaryAddress: 'House 1, Lahore, Lahore, Lahore, Punjab' },
      photo: fileRef('photo'),
    },
    posts,
    relevantQualification: tech || scenario === 'udc-it' ? 'Bachelor' : 'Primary',
    academics: [{ institute: 'Example Board', obtained: 60, total: 100 }],
    technical: { qualifications: [
      ...(tech ? [{ code: 'B1' as const, institute: 'Demo Institute' }] : []),
      ...(!tech || driver ? [{ code: 'NONTECH' as const, institute: 'Example Institute' }] : []),
    ] },
    ...(tech && { techExperience: { orgs: [{ name: 'Demo Organisation' }] } }),
    ...(driver && {
      driving: { licenceType: 'LTV' },
    }),
    documents: { bundle: fileRef('documents', 'pdf') },
    testCenter: 'lahore',
    declarationAccepted: true,
  };
}
