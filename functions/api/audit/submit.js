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
import { allowedInviteCategories, verifyTaskInvite } from './_lib/task-invite.js';
import { shaHex, validateReusableLink } from './_lib/reusable-key.js';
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
  const inviteToken = request.headers.get('x-audit-task-invite');
  const invite = inviteToken ? await verifyTaskInvite(inviteToken, env.AI_SUBMIT_PASS_PREV) : null;
  const reusable = inviteToken?.startsWith('p1.') ? await validateReusableLink(db, inviteToken) : null;
  const authorized = inviteToken ? Boolean(invite || reusable) : await verifyPasscode(candidatePass, allowed);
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

  if ((invite || reusable) && (validation.data.project !== 'etalase-bima' || validation.data.audit_round !== 1 || validation.data.findings.length > 15 ||
      validation.data.findings.some(f => !allowedInviteCategories.has(f.category) || f.repro_steps.length))) {
    return jsonResponse({ status: 'REJECTED', error: 'This link accepts up to 15 defensive Etalase findings in round 1, without execution steps.' }, 400);
  }
  // Exact report retries through the reusable link must not create another batch.
  const nowIso = new Date().toISOString();
  const receiptOverride = invite?.receiptId || (reusable ?
    'AUD-' + nowIso.slice(0,10).replace(/-/g,'') + '-' + (await shaHex(JSON.stringify([
      reusable.hash, validation.data.project, validation.data.findings
    ]))).slice(0,32).toUpperCase() : undefined);
  const alreadyUsed = async () => Boolean(await db.prepare('SELECT id FROM audit_batches WHERE id = ?').bind(receiptOverride).first());
  const usedResponse = () => jsonResponse({ status: 'ALREADY_SUBMITTED', receipt_id: receiptOverride,
    receipt_text: 'STATUS: ALREADY_SUBMITTED\nRECEIPT_ID: ' + receiptOverride }, 409);
  if (receiptOverride && await alreadyUsed()) return usedResponse();
  let saved;
  try {
    saved = await saveAuditSubmission(db, validation.data, { ipHash, receiptOverride, nowIso });
  } catch (error) {
    if (receiptOverride && await alreadyUsed()) return usedResponse();
    throw error;
  }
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
