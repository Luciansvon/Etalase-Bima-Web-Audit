import { jsonResponse, methodNotAllowed } from './_lib/http.js';
import { parseJsonBody, VALID_STATUSES } from './_lib/schema.js';
import {
  readBoundedText,
  extractBearerToken,
  verifyPasscode,
  hashClientIp,
  isRateLimited,
  recordAuthFailure,
  clearAuthFailures,
} from './_lib/security.js';
import { updateFindingStatus } from './_lib/storage.js';

export async function onRequestPatch({ request, env }) {
  const db = env?.AUDIT_DB;
  if (!db) {
    return jsonResponse({ status: 'ERROR', error: 'AUDIT_DB binding is not configured' }, 500);
  }

  const ipHash = await hashClientIp(request, env.IP_HASH_SALT || '');
  const limitState = await isRateLimited(db, ipHash, 'admin');
  if (limitState.blocked) {
    return jsonResponse(
      { status: 'RATE_LIMITED', error: 'Too many failed authentication attempts' },
      429,
      { 'Retry-After': String(limitState.retryAfterSec) }
    );
  }

  const token = extractBearerToken(request);
  const authorized = await verifyPasscode(token, [env.ADMIN_PASS]);
  if (!authorized) {
    const failState = await recordAuthFailure(db, ipHash, 'admin');
    if (failState.blocked) {
      return jsonResponse(
        { status: 'RATE_LIMITED', error: 'Too many failed authentication attempts' },
        429,
        { 'Retry-After': String(failState.retryAfterSec) }
      );
    }
    return jsonResponse({ status: 'UNAUTHORIZED', error: 'Admin authentication required' }, 401);
  }

  await clearAuthFailures(db, ipHash, 'admin');

  const ct = (request.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) {
    return jsonResponse({ status: 'BAD_REQUEST', error: 'Content-Type must be application/json' }, 400);
  }

  const bodyRead = await readBoundedText(request, 8192);
  if (!bodyRead.ok) {
    return jsonResponse({ status: 'REJECTED', error: bodyRead.error }, bodyRead.status);
  }

  const parsed = parseJsonBody(bodyRead.text);
  if (!parsed.ok) {
    return jsonResponse({ status: 'BAD_REQUEST', error: parsed.error }, 400);
  }

  const id = typeof parsed.value.id === 'string' ? parsed.value.id.trim() : '';
  const status = typeof parsed.value.status === 'string' ? parsed.value.status.trim().toLowerCase() : '';

  if (!id || id.length > 64) {
    return jsonResponse({ status: 'BAD_REQUEST', error: 'Valid finding id is required' }, 400);
  }
  if (!VALID_STATUSES.has(status)) {
    return jsonResponse(
      { status: 'BAD_REQUEST', error: 'status must be one of open, verified, false_positive, fixed' },
      400
    );
  }

  const result = await updateFindingStatus(db, id, status);
  if (!result.updated) {
    return jsonResponse({ status: 'NOT_FOUND', error: 'Finding not found' }, 404);
  }

  return jsonResponse({ updated: true, id, status }, 200);
}

export async function onRequest() {
  return methodNotAllowed(['PATCH']);
}
