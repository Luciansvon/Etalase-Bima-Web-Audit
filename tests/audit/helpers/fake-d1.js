import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

/**
 * Zero-dependency pure-JS in-memory D1 fake compatible with Node 18+.
 * Implements the exact SQL operations used by AI Audit Bridge (Tasks 3-5).
 */

export async function createFakeD1() {
  const batches = new Map();
  const findings = new Map(); // id -> row
  const findingsByKey = new Map(); // `${project}\0${fingerprint}` -> id
  const authAttempts = new Map(); // `${ip_hash}\0${scope}` -> row

  function normalizeSql(sql) {
    return sql.replace(/\s+/g, ' ').trim();
  }

  function execute(rawSql, params) {
    const sql = normalizeSql(rawSql);

    // ── auth_attempts ──────────────────────────────────────────────
    if (/^SELECT .+ FROM auth_attempts WHERE ip_hash = \? AND scope = \?$/i.test(sql)) {
      const [ipHash, scope] = params;
      const row = authAttempts.get(`${ipHash}\0${scope}`) || null;
      return { results: row ? [{ ...row }] : [], meta: { changes: 0 } };
    }

    if (/^INSERT INTO auth_attempts/i.test(sql)) {
      const [ipHash, scope, failCount, windowStart] = params;
      authAttempts.set(`${ipHash}\0${scope}`, {
        ip_hash: ipHash,
        scope,
        fail_count: failCount,
        window_start: windowStart,
      });
      return { results: [], meta: { changes: 1 } };
    }

    if (/^DELETE FROM auth_attempts WHERE ip_hash = \? AND scope = \?$/i.test(sql)) {
      const [ipHash, scope] = params;
      const existed = authAttempts.delete(`${ipHash}\0${scope}`);
      return { results: [], meta: { changes: existed ? 1 : 0 } };
    }

    if (/^DELETE FROM auth_attempts WHERE window_start < \?$/i.test(sql)) {
      const [cutoff] = params;
      let changes = 0;
      for (const [key, row] of authAttempts.entries()) {
        if (row.window_start < cutoff) {
          authAttempts.delete(key);
          changes += 1;
        }
      }
      return { results: [], meta: { changes } };
    }

    // ── audit_batches ──────────────────────────────────────────────
    if (/^INSERT INTO audit_batches/i.test(sql)) {
      const [
        id,
        project,
        audit_round,
        provider,
        model_note,
        audited_at,
        received_at,
        finding_count,
        duplicate_count,
        ip_hash,
      ] = params;
      batches.set(id, {
        id,
        project,
        audit_round,
        provider,
        model_note,
        audited_at,
        received_at,
        finding_count,
        duplicate_count,
        ip_hash,
      });
      return { results: [], meta: { changes: 1 } };
    }

    if (/^SELECT .+ FROM audit_batches/i.test(sql)) {
      let rows = [...batches.values()];
      let pIdx = 0;
      if (/WHERE project = \?/i.test(sql)) {
        const project = params[pIdx++];
        rows = rows.filter((r) => r.project === project);
      }
      rows.sort((a, b) => b.received_at.localeCompare(a.received_at));
      if (/LIMIT \?/i.test(sql)) {
        const limit = params[pIdx++];
        rows = rows.slice(0, limit);
      }
      return { results: rows.map((r) => ({ ...r })), meta: { changes: 0 } };
    }

    // ── audit_findings ─────────────────────────────────────────────
    if (/^SELECT fingerprint, status, last_round FROM audit_findings WHERE project = \? AND fingerprint IN/i.test(sql)) {
      const project = params[0];
      const fps = new Set(params.slice(1));
      const matched = [];
      for (const fp of fps) {
        const id = findingsByKey.get(`${project}\0${fp}`);
        if (id) {
          const r = findings.get(id);
          matched.push({ fingerprint: r.fingerprint, status: r.status, last_round: r.last_round });
        }
      }
      return { results: matched, meta: { changes: 0 } };
    }

    if (/^INSERT INTO audit_findings/i.test(sql) && /ON CONFLICT\s*\(project,\s*fingerprint\)\s*DO UPDATE/i.test(sql)) {
      const [
        id,
        batch_id,
        project,
        fingerprint,
        local_id,
        title,
        severity,
        category,
        location,
        repro_steps_json,
        expected,
        actual,
        evidence,
        confidence,
        suggested_fix,
        status,
        first_round,
        last_round,
        seen_count,
        created_at,
        updated_at,
      ] = params;

      const key = `${project}\0${fingerprint}`;
      const existingId = findingsByKey.get(key);
      if (!existingId) {
        const row = {
          id,
          batch_id,
          project,
          fingerprint,
          local_id,
          title,
          severity,
          category,
          location,
          repro_steps_json,
          expected,
          actual,
          evidence,
          confidence,
          suggested_fix,
          status,
          first_round,
          last_round,
          seen_count,
          created_at,
          updated_at,
        };
        findings.set(id, row);
        findingsByKey.set(key, id);
      } else {
        const cur = findings.get(existingId);
        const reopened = cur.status === 'fixed' && last_round > cur.last_round;
        cur.seen_count += 1;
        cur.last_round = Math.max(cur.last_round, last_round);
        cur.evidence = evidence;
        cur.updated_at = updated_at;
        if (reopened) {
          cur.status = 'open';
        }
      }
      return { results: [], meta: { changes: 1 } };
    }

    if (/^SELECT .+ FROM audit_findings/i.test(sql)) {
      let rows = [...findings.values()];
      let pIdx = 0;
      if (/project = \?/i.test(sql)) {
        const val = params[pIdx++];
        rows = rows.filter((r) => r.project === val);
      }
      if (/severity = \?/i.test(sql)) {
        const val = params[pIdx++];
        rows = rows.filter((r) => r.severity === val);
      }
      if (/status = \?/i.test(sql)) {
        const val = params[pIdx++];
        rows = rows.filter((r) => r.status === val);
      }
      rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      if (/LIMIT \?/i.test(sql)) {
        const limit = params[pIdx++];
        rows = rows.slice(0, limit);
      }
      return { results: rows.map((r) => ({ ...r })), meta: { changes: 0 } };
    }

    if (/^UPDATE audit_findings SET status = \?, updated_at = \? WHERE id = \?$/i.test(sql)) {
      const [status, updated_at, id] = params;
      const cur = findings.get(id);
      if (!cur) return { results: [], meta: { changes: 0 } };
      cur.status = status;
      cur.updated_at = updated_at;
      return { results: [], meta: { changes: 1 } };
    }

    throw new Error(`FakeD1 unsupported SQL: ${sql}`);
  }

  function makeStatement(sql, bound = []) {
    return {
      sql,
      bound,
      bind(...args) {
        return makeStatement(sql, args);
      },
      async first() {
        const out = execute(sql, bound);
        return out.results[0] ?? null;
      },
      async all() {
        return execute(sql, bound);
      },
      async run() {
        return execute(sql, bound);
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql);
    },
    async batch(stmts) {
      const results = [];
      for (const stmt of stmts) {
        results.push(await stmt.run());
      }
      return results;
    },
  };
}
