import type { ApplicationConfig } from '../config';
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
      address: { houseNo: '1', tehsil: 'Lahore', city: 'Lahore', province: 'Punjab', district: 'Lahore' },
      photo: fileRef('photo'), cnicFront: fileRef('cnic-front'), cnicBack: fileRef('cnic-back'), domicileScan: fileRef('domicile'),
    },
    posts,
    relevantQualification: tech || scenario === 'udc-it' ? 'Bachelor' : 'Primary',
    academics: [{ institute: 'Example Board', obtained: 60, total: 100, certificate: fileRef('academic') }],
    ...(tech && {
      technical: {
        qualification: 'B1', trainingInstitute: 'Demo Institute', supervisor: 'Demo Supervisor',
        trainingFrom: '2024-01-01', trainingTo: '2025-03-05', certificate: fileRef('training'),
      },
      techExperience: { orgs: [{ name: 'Demo Organisation', certificate: fileRef('work') }] },
    }),
    ...(driver && {
      driving: { licenceType: 'LTV', front: fileRef('licence-front'), back: fileRef('licence-back') },
    }),
    documents: { degrees: [fileRef('degree', 'pdf')] },
    testCenter: 'Lahore',
    declarationAccepted: true,
  };
}
