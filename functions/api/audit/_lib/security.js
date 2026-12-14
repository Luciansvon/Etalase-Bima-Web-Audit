export const MAX_BODY_BYTES = 262144;
export const MIN_PASSCODE_LEN = 24;
export const RATE_LIMIT_MAX_FAILS = 5;
export const RATE_LIMIT_WINDOW_SEC = 900;
export const RATE_LIMIT_PRUNE_AGE_SEC = 86400;

async function sha256Bytes(text) {
  const encoded = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', encoded);
  return new Uint8Array(buf);
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function readBoundedText(request, maxBytes = MAX_BODY_BYTES) {
  const clHeader = request.headers.get('content-length');
  if (clHeader !== null) {
    const parsedLen = Number(clHeader);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: `Payload exceeds ${maxBytes} bytes limit` };
    }
  }

  if (!request.body) {
    return { ok: true, text: '' };
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel errors
        }
        return { ok: false, status: 413, error: `Payload exceeds ${maxBytes} bytes limit` };
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Already released
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder('utf-8').decode(merged) };
}

export async function verifyPasscode(input, allowedList = []) {
  if (typeof input !== 'string') return false;
  const trimmedInput = input.trim();
  if (trimmedInput.length < MIN_PASSCODE_LEN) return false;

  const validCandidates = allowedList
    .filter((c) => typeof c === 'string')
    .map((c) => c.trim())
    .filter((c) => c.length >= MIN_PASSCODE_LEN);

  if (validCandidates.length === 0) return false;

  const inputHash = await sha256Bytes(trimmedInput);
  let matched = false;
  for (const candidate of validCandidates) {
    const candHash = await sha256Bytes(candidate);
    if (constantTimeEqual(inputHash, candHash)) {
      matched = true;
    }
  }
  return matched;
}

export function extractBearerToken(request) {
  const auth = request.headers.get('authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export async function hashClientIp(request, salt = '') {
  const cfIp = request.headers.get('cf-connecting-ip');
  const xff = request.headers.get('x-forwarded-for');
  const rawIp = (cfIp && cfIp.trim()) || (xff && xff.split(',')[0].trim()) || 'local-dev';
  const digest = await sha256Bytes(`${String(salt)}:${rawIp}`);
  return bytesToHex(digest);
}

export async function isRateLimited(db, ipHash, scope, nowSec = Math.floor(Date.now() / 1000)) {
  const row = await db
    .prepare('SELECT fail_count, window_start FROM auth_attempts WHERE ip_hash = ? AND scope = ?')
    .bind(ipHash, scope)
    .first();

  if (!row) return { blocked: false, retryAfterSec: 0 };
  const elapsed = nowSec - Number(row.window_start);
  if (elapsed >= RATE_LIMIT_WINDOW_SEC) {
    return { blocked: false, retryAfterSec: 0 };
  }
  if (Number(row.fail_count) >= RATE_LIMIT_MAX_FAILS) {
    return { blocked: true, retryAfterSec: Math.max(1, RATE_LIMIT_WINDOW_SEC - elapsed) };
  }
  return { blocked: false, retryAfterSec: 0 };
}

export async function recordAuthFailure(db, ipHash, scope, nowSec = Math.floor(Date.now() / 1000)) {
  const existing = await db
    .prepare('SELECT fail_count, window_start FROM auth_attempts WHERE ip_hash = ? AND scope = ?')
    .bind(ipHash, scope)
    .first();

  let failCount = 1;
  let windowStart = nowSec;
  if (existing && nowSec - Number(existing.window_start) < RATE_LIMIT_WINDOW_SEC) {
    failCount = Number(existing.fail_count) + 1;
    windowStart = Number(existing.window_start);
  }

  const pruneCutoff = nowSec - RATE_LIMIT_PRUNE_AGE_SEC;
  await db.batch([
    db
      .prepare(
        'INSERT INTO auth_attempts (ip_hash, scope, fail_count, window_start) VALUES (?, ?, ?, ?) ON CONFLICT(ip_hash, scope) DO UPDATE SET fail_count = excluded.fail_count, window_start = excluded.window_start'
      )
      .bind(ipHash, scope, failCount, windowStart),
    db.prepare('DELETE FROM auth_attempts WHERE window_start < ?').bind(pruneCutoff),
  ]);

  const blocked = failCount >= RATE_LIMIT_MAX_FAILS;
  const retryAfterSec = blocked ? Math.max(1, RATE_LIMIT_WINDOW_SEC - (nowSec - windowStart)) : 0;
  return { blocked, retryAfterSec };
}

export async function clearAuthFailures(db, ipHash, scope) {
  await db
    .prepare('DELETE FROM auth_attempts WHERE ip_hash = ? AND scope = ?')
    .bind(ipHash, scope)
    .run();
}
