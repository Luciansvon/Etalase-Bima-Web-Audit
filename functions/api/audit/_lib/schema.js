export const PROJECT_SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export const SEVERITY_MAP = Object.freeze({
  p0: 'P0',
  critical: 'P0',
  p1: 'P1',
  high: 'P1',
  p2: 'P2',
  medium: 'P2',
  p3: 'P3',
  low: 'P3',
});

export const VALID_SEVERITIES = new Set(['P0', 'P1', 'P2', 'P3']);
export const VALID_STATUSES = new Set(['open', 'verified', 'false_positive', 'fixed']);
export const VALID_CONFIDENCES = new Set(['high', 'medium', 'low']);

export const FIELD_LIMITS = Object.freeze({
  maxFindings: 50,
  maxRound: 10000,
  title: 200,
  location: 300,
  category: 64,
  expected: 2000,
  actual: 2000,
  evidence: 12000,
  suggested_fix: 2000,
  local_id: 64,
  provider: 64,
  model_note: 200,
  maxReproSteps: 20,
  reproStepLen: 500,
});

export function stripCodeFences(rawText) {
  if (typeof rawText !== 'string') return '';
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  const withoutOpen = trimmed.replace(/^```[a-zA-Z0-9_-]*[ \t]*\r?\n/, '');
  if (withoutOpen === trimmed) return trimmed;
  return withoutOpen.replace(/\r?\n```[ \t]*$/, '').trim();
}

export function parseJsonBody(rawText) {
  const cleaned = stripCodeFences(rawText);
  if (!cleaned) {
    return { ok: false, error: 'Request body is empty' };
  }
  try {
    const value = JSON.parse(cleaned);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, error: 'Payload root must be a JSON object' };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, error: 'Invalid JSON syntax' };
  }
}

function asTrimmedString(val) {
  return typeof val === 'string' ? val.trim() : '';
}

export function validateAuditPayload(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: [{ path: '$', message: 'Payload root must be a JSON object' }] };
  }

  const project = asTrimmedString(obj.project).toLowerCase();
  if (!project || !PROJECT_SLUG_RE.test(project)) {
    errors.push({
      path: 'project',
      message: 'Required slug matching ^[a-z0-9][a-z0-9._-]{0,63}$',
    });
  }

  const roundRaw = obj.audit_round;
  const audit_round = typeof roundRaw === 'number' ? roundRaw : Number(roundRaw);
  if (!Number.isInteger(audit_round) || audit_round < 1 || audit_round > FIELD_LIMITS.maxRound) {
    errors.push({
      path: 'audit_round',
      message: `Required integer between 1 and ${FIELD_LIMITS.maxRound}`,
    });
  }

  const metaIn = obj.agent_meta && typeof obj.agent_meta === 'object' && !Array.isArray(obj.agent_meta)
    ? obj.agent_meta
    : {};
  const provider = asTrimmedString(metaIn.provider).slice(0, FIELD_LIMITS.provider) || 'unknown';
  const model_note = asTrimmedString(metaIn.model_note).slice(0, FIELD_LIMITS.model_note);
  const audited_at = asTrimmedString(metaIn.audited_at) || new Date().toISOString();

  if (!Array.isArray(obj.findings) || obj.findings.length < 1 || obj.findings.length > FIELD_LIMITS.maxFindings) {
    errors.push({
      path: 'findings',
      message: `Required array containing between 1 and ${FIELD_LIMITS.maxFindings} findings`,
    });
    return { ok: false, errors };
  }

  const normalizedFindings = [];
  obj.findings.forEach((f, idx) => {
    const base = `findings[${idx}]`;
    if (!f || typeof f !== 'object' || Array.isArray(f)) {
      errors.push({ path: base, message: 'Each finding must be a JSON object' });
      return;
    }

    const title = asTrimmedString(f.title);
    if (!title || title.length > FIELD_LIMITS.title) {
      errors.push({ path: `${base}.title`, message: `Required non-empty string (max ${FIELD_LIMITS.title} chars)` });
    }

    const sevKey = asTrimmedString(f.severity).toLowerCase();
    const severity = SEVERITY_MAP[sevKey];
    if (!severity) {
      errors.push({
        path: `${base}.severity`,
        message: 'Must be one of P0, P1, P2, P3 (or critical, high, medium, low)',
      });
    }

    const location = asTrimmedString(f.location);
    if (!location || location.length > FIELD_LIMITS.location) {
      errors.push({ path: `${base}.location`, message: `Required non-empty string (max ${FIELD_LIMITS.location} chars)` });
    }

    const expected = asTrimmedString(f.expected);
    if (!expected || expected.length > FIELD_LIMITS.expected) {
      errors.push({ path: `${base}.expected`, message: `Required non-empty string (max ${FIELD_LIMITS.expected} chars)` });
    }

    const actual = asTrimmedString(f.actual);
    if (!actual || actual.length > FIELD_LIMITS.actual) {
      errors.push({ path: `${base}.actual`, message: `Required non-empty string (max ${FIELD_LIMITS.actual} chars)` });
    }

    const evidence = asTrimmedString(f.evidence);
    if (!evidence || evidence.length > FIELD_LIMITS.evidence) {
      errors.push({ path: `${base}.evidence`, message: `Required non-empty string (max ${FIELD_LIMITS.evidence} chars)` });
    }

    const category = asTrimmedString(f.category) || 'general';
    if (category.length > FIELD_LIMITS.category) {
      errors.push({ path: `${base}.category`, message: `Max ${FIELD_LIMITS.category} chars` });
    }

    const suggested_fix = asTrimmedString(f.suggested_fix);
    if (suggested_fix.length > FIELD_LIMITS.suggested_fix) {
      errors.push({ path: `${base}.suggested_fix`, message: `Max ${FIELD_LIMITS.suggested_fix} chars` });
    }

    const confRaw = asTrimmedString(f.confidence).toLowerCase() || 'medium';
    const confidence = VALID_CONFIDENCES.has(confRaw) ? confRaw : null;
    if (!confidence) {
      errors.push({ path: `${base}.confidence`, message: 'Must be one of high, medium, low' });
    }

    let repro_steps = [];
    if (f.repro_steps !== undefined) {
      if (!Array.isArray(f.repro_steps) || f.repro_steps.length > FIELD_LIMITS.maxReproSteps) {
        errors.push({
          path: `${base}.repro_steps`,
          message: `Must be an array of at most ${FIELD_LIMITS.maxReproSteps} steps`,
        });
      } else {
        repro_steps = f.repro_steps.map((step, sIdx) => {
          const s = asTrimmedString(step);
          if (s.length > FIELD_LIMITS.reproStepLen) {
            errors.push({
              path: `${base}.repro_steps[${sIdx}]`,
              message: `Max ${FIELD_LIMITS.reproStepLen} chars`,
            });
          }
          return s;
        }).filter(Boolean);
      }
    }

    const local_id = asTrimmedString(f.local_id).slice(0, FIELD_LIMITS.local_id) || `F-${idx + 1}`;

    normalizedFindings.push({
      local_id,
      title,
      severity,
      category,
      location,
      repro_steps,
      expected,
      actual,
      evidence,
      confidence: confidence || 'medium',
      suggested_fix,
    });
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      project,
      audit_round,
      agent_meta: { provider, model_note, audited_at },
      findings: normalizedFindings,
    },
  };
}

export async function computeFingerprint(project, location, title) {
  const normProject = String(project || '').trim().toLowerCase();
  const normLoc = String(location || '').trim().toLowerCase();
  const normTitle = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const input = `${normProject}|${normLoc}|${normTitle}`;
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
