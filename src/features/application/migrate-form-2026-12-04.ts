import { cities } from './data/cities';
import { provinces } from './data/districts';
import { allTestCentres } from './data/test-centres';
import { composePermanentAddress } from './logic/address';
import { licenceCategories } from './logic/derive';
import { testCentres } from './test-centers';

type Data = Record<string, unknown>;

function record(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function numeric(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : undefined;
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value.trim())) return undefined;
  const result = Number(value);
  return Number.isFinite(result) ? result : undefined;
}

function migratedCentre(value: string, submitted: boolean) {
  const allowed = submitted ? allTestCentres : testCentres;
  const search = value.trim().toLowerCase();
  const exact = allowed.find(({ id, label }) => [id, label.toLowerCase()].includes(search));
  if (exact) return exact.id;
  const matches = allowed.filter(({ label }) => label.split(' (')[0].toLowerCase() === search);
  return matches.length === 1 ? matches[0].id : submitted ? value : undefined;
}

export function migrateSavedForm(original: Data, submitted: boolean, extractedCentre?: string | null) {
  const data = structuredClone(original);
  const changes: string[] = [];
  const personal = record(data.personal);
  const address = record(personal.address);
  if (Object.hasOwn(personal, 'address')) {
    const before = JSON.stringify(address);
    const oldAddress = Object.hasOwn(address, 'houseNo') || Object.hasOwn(address, 'streetNo');
    if (!text(address.permanentAddress)) {
      const house = text(address.houseNo);
      const street = text(address.streetNo);
      const parts = [house && 'House ' + house, street && 'Street ' + street].filter(Boolean);
      if (parts.length) address.permanentAddress = parts.join(', ');
    }
    delete address.houseNo;
    delete address.streetNo;
    const city = text(address.city);
    const province = provinces.find((item) => item === address.province);
    if (city && (city !== 'Other' || oldAddress)) {
      const listed = province && cities[province].find((item) => item.toLowerCase() === city.toLowerCase());
      address.city = listed ?? 'Other';
      if (!listed) address.cityOther = city;
    }
    if (!Object.hasOwn(address, 'temporaryAddress') && address.sameAsPermanent !== false) {
      const composed = composePermanentAddress({
        permanentAddress: text(address.permanentAddress), tehsil: text(address.tehsil),
        city: text(address.city), cityOther: text(address.cityOther), district: text(address.district),
        districtOther: text(address.districtOther), province,
      });
      if (composed) {
        address.temporaryAddress = composed;
        address.sameAsPermanent = true;
      }
    }
    if (JSON.stringify(address) !== before) changes.push('postal address');
  }

  const technical = record(data.technical);
  const oldCategory = text(technical.qualification) ?? text(technical.techQual) ?? text(data.techQual);
  const historicalCategories = [...licenceCategories, 'Equivalent', 'Others'];
  const category = historicalCategories.find((item) => item === oldCategory);
  const oldTechnicalKeys = ['qualification', 'techQual', 'trainingInstitute', 'supervisor', 'trainingFrom', 'trainingTo', 'certificate', 'speciality'];
  if (oldCategory || oldTechnicalKeys.some((key) => Object.hasOwn(technical, key))) {
    if (!technical.licences && category) {
      technical.licences = [{
        category, institute: text(technical.trainingInstitute) ?? '', supervisor: text(technical.supervisor) ?? '',
        from: text(technical.trainingFrom) ?? null, to: text(technical.trainingTo) ?? null,
        ...(technical.certificate ? { certificate: technical.certificate } : {}),
        ...(technical.speciality ? { speciality: technical.speciality } : {}),
      }];
    }
    if (oldCategory === 'None' && !technical.licences) technical.none = true;
    for (const key of oldTechnicalKeys) delete technical[key];
    delete data.techQual;
    data.technical = technical;
    changes.push('technical qualification');
  }

  if (Array.isArray(data.academics)) {
    const before = JSON.stringify(data.academics);
    data.academics = data.academics.map((value: unknown) => {
      const row = record(value);
      const hasOldFields = ['grade', 'percentage', 'certificate', 'marksObtained', 'totalMarks'].some((key) => Object.hasOwn(row, key));
      if (!hasOldFields) return row;
      const obtained = numeric(row.obtained ?? row.marksObtained) ?? numeric(row.grade);
      const total = numeric(row.total ?? row.totalMarks);
      for (const key of ['obtained', 'total', 'grade', 'percentage', 'certificate', 'marksObtained', 'totalMarks']) delete row[key];
      if (obtained !== undefined) row.obtained = obtained;
      if (total !== undefined) row.total = total;
      return row;
    });
    if (JSON.stringify(data.academics) !== before) changes.push('academic qualifications');
  }

  const oldCentre = text(data.testCenter) ?? (submitted ? text(extractedCentre) : undefined);
  const centre = oldCentre && migratedCentre(oldCentre, submitted);
  if (centre !== data.testCenter || (submitted && centre && centre !== extractedCentre)) {
    if (centre) data.testCenter = centre;
    else delete data.testCenter;
    changes.push(centre ? 'test centre' : 'test centre cleared');
  }

  const documents = record(data.documents);
  const removed = ['cnicFront', 'cnicBack', 'domicileScan'].filter((key) => Object.hasOwn(personal, key));
  for (const key of removed) delete personal[key];
  if (Object.hasOwn(documents, 'degrees')) {
    delete documents.degrees;
    removed.push('degrees');
  }
  if (removed.length) changes.push('retired document keys');
  if (submitted && data.legacy !== true && (changes.length || (centre && !allTestCentres.some(({ id }) => id === centre)))) {
    data.legacy = true;
    changes.push('legacy submission');
  }
  return { data, changes, centre: centre ?? null };
}

export function migratedTechnicalCertificatePath(path: string, data: Data) {
  const licenses = record(data.technical).licences;
  return path === 'technical.certificate' && Array.isArray(licenses) && licenses.length > 0 ?
    'technical.licences.0.certificate' : path;
}
