import { z } from 'zod';
import { checkReasonText, reasonFields } from './reasons';

export const rejectVoucherSchema = z.strictObject(reasonFields).superRefine(checkReasonText);
