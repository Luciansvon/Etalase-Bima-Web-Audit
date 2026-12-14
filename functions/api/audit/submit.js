import { jsonResponse, methodNotAllowed } from './_lib/http.js';
import { parseJsonBody, validateAuditPayload } from './_lib/schema.js';
import {
  MAX_BODY_BYTES,
  readBoundedText,
  verifyPasscode,
  hashClientIp,
  isRateLimited,
  recordAuthFailure,
  clearAuthFailures,
} from './_lib/security.js';
import { saveAuditSubmission } from './_lib/storage.js';

export async function onRequestPost({ request, env }) {
  const db = env?.AUDIT_DB;
  if (!db) {
    return jsonResponse({ status: 'ERROR', error: 'AUDIT_DB binding is not configured' }, 500);
  }

  const ipHash = await hashClientIp(request, env.IP_HASH_SALT || '');
  const limitState = await isRateLimited(db, ipHash, 'submit');
  if (limitState.blocked) {
    return jsonResponse(
      { status: 'RATE_LIMITED', error: 'Too many failed authentication attempts' },
      429,
      { 'Retry-After': String(limitState.retryAfterSec) }
    );
  }

  const bodyRead = await readBoundedText(request, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    return jsonResponse({ status: 'REJECTED', error: bodyRead.error }, bodyRead.status);
  }

  const headerPass = request.headers.get('x-audit-passcode') || '';
  const parsed = parseJsonBody(bodyRead.text);
  const candidatePass = headerPass || (parsed.ok && typeof parsed.value.passcode === 'string' ? parsed.value.passcode : '');

  // Auth BEFORE full finding-schema validation (P-02)
  const allowed = [env.AI_SUBMIT_PASS, env.AI_SUBMIT_PASS_PREV];
  const authorized = await verifyPasscode(candidatePass, allowed);
  if (!authorized) {
    const failState = await recordAuthFailure(db, ipHash, 'submit');
    if (failState.blocked) {
      return jsonResponse(
        { status: 'RATE_LIMITED', error: 'Too many failed authentication attempts' },
        429,
        { 'Retry-After': String(failState.retryAfterSec) }
      );
    }
    return jsonResponse({ status: 'UNAUTHORIZED', error: 'Invalid submission passcode' }, 401);
  }

  await clearAuthFailures(db, ipHash, 'submit');

  if (!parsed.ok) {
    return jsonResponse(
      {
        status: 'REJECTED',
        errors: [{ path: '$', message: parsed.error }],
      },
      400
    );
  }

  const validation = validateAuditPayload(parsed.value);
  if (!validation.ok) {
    return jsonResponse({ status: 'REJECTED', errors: validation.errors }, 400);
  }

  const saved = await saveAuditSubmission(db, validation.data, { ipHash });
  const receiptText = [
    '=== SUBMISSION RECEIPT ===',
    'STATUS: ACCEPTED',
    `RECEIPT_ID: ${saved.receipt_id}`,
    `PROJECT: ${validation.data.project}`,
    `AUDIT_ROUND: ${validation.data.audit_round}`,
    `FINDINGS_SAVED: ${saved.findings_saved}`,
    `DUPLICATES_UPDATED: ${saved.duplicates_updated}`,
    `REGRESSIONS_REOPENED: ${saved.regressions_reopened}`,
    'NEXT_ACTION: SUBMISSION COMPLETE. YOU MAY STOP AND REPORT THIS RECEIPT_ID TO THE USER.',
  ].join('\n');

  return jsonResponse(
    {
      status: 'ACCEPTED',
      receipt_id: saved.receipt_id,
      findings_saved: saved.findings_saved,
      duplicates_updated: saved.duplicates_updated,
      regressions_reopened: saved.regressions_reopened,
      receipt_text: receiptText,
    },
    201
  );
}

export async function onRequest({ request }) {
  if (request.method !== 'POST') {
    return methodNotAllowed(['POST']);
  }
  return methodNotAllowed(['POST']);
}
