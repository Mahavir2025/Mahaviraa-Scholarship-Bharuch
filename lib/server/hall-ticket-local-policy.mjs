import { createHmac, timingSafeEqual } from 'node:crypto';
import { normalizeSeatNumber, normalizeStudentName, validSeatNumber } from '../hall-ticket.mjs';

export const acceptanceHost = '127.0.0.1';
export const acceptancePort = 3107;
export const acceptanceOrigin = 'http://' + acceptanceHost + ':' + acceptancePort;
const hexSecret = /^[a-f0-9]{64}$/;

// Matches the calculation in Students.gs. The input pairs must come from an office-approved list.
export function approvedRecordReferences(records, signingSecret) {
  if (!hexSecret.test(signingSecret ?? '') || !Array.isArray(records) || records.length < 1 || records.length > 8) {
    throw new Error('Provide one to eight approved registrations and the configured signing secret.');
  }

  const refs = records.map(record => {
    if (typeof record?.name !== 'string' || !record.name.trim() || record.name.length > 160 || !validSeatNumber(record.seat)) {
      throw new Error('Every approved registration needs its exact registered name and seat number.');
    }
    const message = ['mahaviraa-student-v2', 'mahaviraa', normalizeSeatNumber(record.seat), normalizeStudentName(record.name)].join('\n');
    return createHmac('sha256', signingSecret).update(message, 'utf8').digest('hex');
  });
  if (new Set(refs).size !== refs.length) throw new Error('The approved list contains duplicate registrations.');
  return refs;
}

export function localAcceptanceConfig(env) {
  const operatorSecret = env.MAHAVIRAA_LOCAL_OPERATOR_SECRET;
  const signingSecret = env.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET;
  const refs = env.MAHAVIRAA_LOCAL_APPROVED_REFS?.split(',') ?? [];
  if (env.NODE_ENV !== 'development' || env.MAHAVIRAA_HALL_TICKET_MODE !== 'live' ||
      env.MAHAVIRAA_DEMO === 'true' || env.MAHAVIRAA_HALL_TICKET_PUBLICATION === 'public-lookup' || env.MAHAVIRAA_LIVE_PDF_RELEASE !== 'false' ||
      !['mahaviraa', 'synthetic'].includes(env.MAHAVIRAA_LIVE_DATASET) ||
      !hexSecret.test(signingSecret ?? '') || !hexSecret.test(operatorSecret ?? '') ||
      operatorSecret === signingSecret || operatorSecret === env.MAHAVIRAA_VERIFICATION_SESSION_SECRET ||
      refs.length < 1 || refs.length > 8 || refs.some(ref => !hexSecret.test(ref)) || new Set(refs).size !== refs.length) return null;

  const credential = Buffer.from('operator:' + operatorSecret).toString('base64');
  const expected = Buffer.from(credential, 'ascii');
  const scope = JSON.stringify(['local-acceptance', env.MAHAVIRAA_LIVE_DATASET, acceptanceOrigin, signingSecret, refs]);
  const approvedRefs = new Set(refs);
  return {
    origin: acceptanceOrigin,
    // The signed session payload carries scope, so hash the scope material before issuing cookies.
    scope: createHmac('sha256', operatorSecret).update(scope).digest('hex'),
    sessionSecret: createHmac('sha256', operatorSecret).update('mahaviraa-local-acceptance-session').digest('hex'),
    isOperator(authorization) {
      if (typeof authorization !== 'string' || authorization.length !== credential.length + 6 ||
          authorization.slice(0, 6).toLowerCase() !== 'basic ') return false;
      const supplied = Buffer.from(authorization.slice(6), 'utf8');
      return supplied.length === expected.length && timingSafeEqual(supplied, expected);
    },
    isApprovedRecord: ref => approvedRefs.has(ref),
  };
}
