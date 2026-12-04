import { createHash } from 'node:crypto';

export function candidateCnic(email: string) {
  const id = createHash('sha256').update(email).digest().readUInt32BE();
  return '35202' + String(id).padStart(10, '0').slice(-8);
}
