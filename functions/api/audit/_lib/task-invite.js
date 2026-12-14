const ttl = 24 * 60 * 60;
const pattern = /^v1\.([1-9]\d{9})\.([a-f0-9]{32})\.([a-f0-9]{64})$/;
const enc = new TextEncoder();
export const allowedInviteCategories = new Set([
  'ui', 'accessibility', 'navigation', 'download', 'maintenance', 'documentation', 'performance', 'code-quality', 'logic',
]);
export async function verifyTaskInvite(token, secret, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || token.length !== 111 ||
      typeof secret !== 'string' || secret.trim().length < 24) return null;
  const m = pattern.exec(token);
  if (!m) return null;
  const [, expiry, nonce, signature] = m;
  if (+expiry <= now || +expiry - now > ttl) return null;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const sig = Uint8Array.from(signature.match(/../g), x => parseInt(x, 16));
  const valid = await crypto.subtle.verify('HMAC', key, sig, enc.encode('etalase-bima/task-submit/v1:' + expiry + ':' + nonce));
  if (!valid) return null;
  const ymd = new Date(+expiry * 1000).toISOString().slice(0, 10).replace(/-/g, '');
  return { receiptId: 'AUD-' + ymd + '-' + nonce.toUpperCase() };
}
