const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
export async function shaHex(text) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));
}
export const ensureLinkTable = db => db.prepare(`CREATE TABLE IF NOT EXISTS audit_task_access (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  token_hash TEXT NOT NULL UNIQUE
)`).run();
export async function replaceLink(db) {
  const token = 'p1.' + hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.prepare('INSERT INTO audit_task_access(slot,token_hash) VALUES(1,?) ON CONFLICT(slot) DO UPDATE SET token_hash=excluded.token_hash').bind(await shaHex(token)).run();
  return token;
}
export async function validateReusableLink(db, token) {
  if (!/^p1\.[a-f0-9]{64}$/.test(token)) return null;
  const hash = await shaHex(token);
  try {
    const found = await db.prepare('SELECT slot FROM audit_task_access WHERE slot=1 AND token_hash=?').bind(hash).first();
    return found ? {hash} : null;
  } catch (error) {
    if (/no such table:\s*audit_task_access/i.test(error?.message || '')) return null;
    throw error;
  }
}
