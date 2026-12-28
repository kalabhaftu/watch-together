import { SCREENING_RSVPS } from '../../../../packages/contracts/scheduled-screenings.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const object = (properties: Record<string, ApiSchema>): ApiSchema =>
  ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const uuid = { type: 'string', format: 'uuid' };
const title = { type: 'string', minLength: 1, maxLength: 120 };
const utcTimestamp = {
  type: 'string', format: 'date-time',
  pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?Z$',
};
const rsvp = { type: 'string', enum: [...SCREENING_RSVPS] };
const count = { type: 'integer', minimum: 0 };
const screening = object({
  id: uuid, roomId: uuid, title, startsAt: utcTimestamp,
  status: { type: 'string', enum: ['scheduled', 'cancelled'] },
  rsvp: { ...rsvp, enum: [...SCREENING_RSVPS, null], nullable: true },
  counts: object({ going: count, maybe: count, declined: count }),
});
const screeningResponse = object({ screening });

export const screeningContracts: Record<string, OperationContract> = {
  'ScreeningsController.list': {
    response: object({ screenings: { type: 'array', maxItems: 100, items: screening } }),
    description: 'Lists upcoming scheduled screenings for a room member, including RSVP counts and their own response.',
  },
  'ScreeningsController.create': {
    body: object({ title, startsAt: utcTimestamp }), response: screeningResponse,
    description: 'The room owner schedules a screening within the next 90 days.',
  },
  'ScreeningsController.rsvp': {
    body: object({ response: rsvp }), response: screeningResponse,
    description: 'Records a room member’s RSVP for an upcoming scheduled screening.',
  },
  'ScreeningsController.cancel': {
    noBody: true, response: screeningResponse,
    description: 'The room owner cancels an upcoming screening. Repeating a cancellation returns the cancelled screening.',
  },
};
