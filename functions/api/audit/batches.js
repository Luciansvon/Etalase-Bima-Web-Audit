import { jsonResponse, methodNotAllowed } from './_lib/http.js';
import { PROJECT_SLUG_RE, VALID_SEVERITIES, VALID_STATUSES } from './_lib/schema.js';
import {
  extractBearerToken,
  verifyPasscode,
  hashClientIp,
  isRateLimited,
  recordAuthFailure,
  clearAuthFailures,
} from './_lib/security.js';
import { listFindings } from './_lib/storage.js';

export async function onRequestGet({ request, env }) {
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

  const url = new URL(request.url);
  const rawProject = (url.searchParams.get('project') || '').trim().toLowerCase();
  const rawSeverity = (url.searchParams.get('severity') || '').trim().toUpperCase();
  const rawStatus = (url.searchParams.get('status') || '').trim().toLowerCase();
  const rawLimit = url.searchParams.get('limit');

  if (rawProject && !PROJECT_SLUG_RE.test(rawProject)) {
    return jsonResponse({ status: 'BAD_REQUEST', error: 'Invalid project slug' }, 400);
  }
  if (rawSeverity && rawSeverity !== 'ALL' && !VALID_SEVERITIES.has(rawSeverity)) {
    return jsonResponse({ status: 'BAD_REQUEST', error: 'Invalid severity filter (P0, P1, P2, P3)' }, 400);
  }
  if (rawStatus && rawStatus !== 'all' && !VALID_STATUSES.has(rawStatus)) {
    return jsonResponse({ status: 'BAD_REQUEST', error: 'Invalid status filter (open, verified, false_positive, fixed)' }, 400);
  }

  let limit = 100;
  if (rawLimit !== null && rawLimit !== '') {
    const parsedLimit = Number(rawLimit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 200) {
      return jsonResponse({ status: 'BAD_REQUEST', error: 'limit must be an integer between 1 and 200' }, 400);
    }
    limit = parsedLimit;
  }

  const data = await listFindings(db, {
    project: rawProject || undefined,
    severity: rawSeverity && rawSeverity !== 'ALL' ? rawSeverity : undefined,
    status: rawStatus && rawStatus !== 'all' ? rawStatus : undefined,
    limit,
  });

  return jsonResponse(data, 200);
}

export async function onRequest() {
  return methodNotAllowed(['GET']);
}
