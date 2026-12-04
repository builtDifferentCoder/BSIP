import type { ApplicationConfig } from '../config';
import type { LicenceCategory } from '../logic/derive';
import type { PostKey } from '../data/posts';
import type { DraftValues } from '../schema/draft';
import type { FileRef } from '../schema/file-ref';

export const config: ApplicationConfig = {
  today: '2026-05-01', ageMin: 18, ageMax: 25, recruitmentYear: 2026,
  feePerPost: 1500, maxUploadBytes: 5 * 1024 * 1024, allowedUploadTypes: ['.jpg', '.jpeg', '.png', '.pdf'],
};

export function fileRef(name = 'certificate', format: FileRef['format'] = 'jpg'): FileRef {
  return {
    publicId: `basip/example-user/${name}`, secureUrl: `https://example.invalid/${name}.${format}`,
    format, bytes: 1024, originalFilename: `${name}.${format}`, resourceType: 'image',
  };
}

export function licenceFixture(category: LicenceCategory = 'B1') {
  return { category, institute: 'Demo Institute', supervisor: 'Demo Supervisor',
    from: '2024-01-01', to: '2025-03-05', certificate: fileRef('training-' + category),
    ...((category === 'Equivalent' || category === 'Others') && { speciality: 'Airframe' }),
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
      cnic: '1234512345671', mobile: '03001234567', gender: 'Female', domicile: 'Lahore',
      address: { permanentAddress: 'House 1', sameAsPermanent: true, tehsil: 'Lahore', city: 'Lahore', province: 'Punjab', district: 'Lahore' },
      photo: fileRef('photo'),
    },
    posts,
    relevantQualification: tech || scenario === 'udc-it' ? 'Bachelor' : 'Primary',
    academics: [{ institute: 'Example Board', obtained: 60, total: 100, certificate: fileRef('academic') }],
    ...(tech && {
      technical: { licences: [licenceFixture()] },
      techExperience: { orgs: [{ name: 'Demo Organisation', certificate: fileRef('work') }] },
    }),
    ...(driver && {
      driving: { licenceType: 'LTV', front: fileRef('licence-front'), back: fileRef('licence-back') },
    }),
    documents: { degrees: [fileRef('degree', 'pdf')] },
    testCenter: 'lahore',
    declarationAccepted: true,
  };
}
