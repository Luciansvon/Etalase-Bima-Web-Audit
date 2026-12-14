(() => {
  const passcodeInput = document.getElementById('passcode');
  const fileInput = document.getElementById('json-file');
  const payloadArea = document.getElementById('json-payload');
  const submitJsonBtn = document.getElementById('submit-json-btn');
  const clearJsonBtn = document.getElementById('clear-json-btn');
  const submitSingleBtn = document.getElementById('submit-single-btn');
  const receiptOutput = document.getElementById('receipt-output');
  const fragment = new URLSearchParams(location.hash.slice(1));
  const taskToken = fragment.get('task');
  if (taskToken) {
    history.replaceState(null, '', location.pathname + location.search);
    document.getElementById('passcode-panel').hidden = true;
    document.getElementById('task-link-mode').hidden = false;
  }

  function stripFences(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed.startsWith('```')) return trimmed;
    const withoutOpen = trimmed.replace(/^```[a-zA-Z0-9_-]*[ \t]*\r?\n/, '');
    if (withoutOpen === trimmed) return trimmed;
    return withoutOpen.replace(/\r?\n```[ \t]*$/, '').trim();
  }

  function setReceipt(text, state) {
    receiptOutput.textContent = text;
    receiptOutput.classList.remove('is-accepted', 'is-rejected');
    if (state === 'accepted') receiptOutput.classList.add('is-accepted');
    if (state === 'rejected') receiptOutput.classList.add('is-rejected');
  }

  async function submitPayload(rawJsonText) {
    const cleaned = stripFences(rawJsonText);
    const pass = passcodeInput.value.trim();

    if (!cleaned) {
      setReceipt('STATUS: REJECTED\nERROR: JSON payload is empty.', 'rejected');
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      setReceipt('STATUS: REJECTED\nERROR: Invalid JSON syntax. Fix JSON formatting and retry.', 'rejected');
      return;
    }

    const headers = { 'Content-Type': 'application/json' };
    if (taskToken) {
      headers['X-Audit-Task-Invite'] = taskToken;
    } else if (pass) {
      headers['X-Audit-Passcode'] = pass;
    }

    submitJsonBtn.disabled = true;
    submitSingleBtn.disabled = true;
    setReceipt('Submitting to /api/audit/submit ...', null);

    try {
      const res = await fetch('/api/audit/submit', {
        method: 'POST',
        headers,
        body: JSON.stringify(parsed),
      });

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (res.ok && data && data.receipt_text) {
        setReceipt(data.receipt_text, 'accepted');
        return;
      }

      if (res.status === 409 && data?.status === 'ALREADY_SUBMITTED') {
        setReceipt(data.receipt_text, 'accepted');
        return;
      }

      if (data && Array.isArray(data.errors)) {
        const lines = [
          '=== SUBMISSION RECEIPT ===',
          'STATUS: REJECTED',
          `HTTP_STATUS: ${res.status}`,
          'ERRORS:',
          ...data.errors.map((err) => `- ${err.path}: ${err.message}`),
          'NEXT_ACTION: FIX THE LISTED FIELDS AND RESUBMIT.',
        ];
        setReceipt(lines.join('\n'), 'rejected');
        return;
      }

      const msg = (data && data.error) || `HTTP ${res.status}`;
      setReceipt(`=== SUBMISSION RECEIPT ===\nSTATUS: REJECTED\nHTTP_STATUS: ${res.status}\nERROR: ${msg}`, 'rejected');
    } catch (err) {
      setReceipt(`STATUS: REJECTED\nNETWORK_ERROR: ${err && err.message ? err.message : 'Request failed'}`, 'rejected');
    } finally {
      submitJsonBtn.disabled = false;
      submitSingleBtn.disabled = false;
    }
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > 262144) {
      setReceipt('STATUS: REJECTED\nERROR: Selected file exceeds 256 KB limit.', 'rejected');
      fileInput.value = '';
      return;
    }
    const text = await file.text();
    payloadArea.value = text;
    setReceipt(`Loaded ${file.name} (${file.size} bytes). Click "Validate & Submit Audit JSON" to send.`, null);
  });

  submitJsonBtn.addEventListener('click', () => {
    submitPayload(payloadArea.value);
  });

  clearJsonBtn.addEventListener('click', () => {
    payloadArea.value = '';
    fileInput.value = '';
    setReceipt('Awaiting submission...', null);
  });

  submitSingleBtn.addEventListener('click', () => {
    const reproRaw = document.getElementById('sf-repro').value;
    const reproSteps = reproRaw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      project: document.getElementById('sf-project').value.trim(),
      audit_round: Number(document.getElementById('sf-round').value) || 1,
      agent_meta: {
        provider: document.getElementById('sf-provider').value.trim() || 'manual-form',
        audited_at: new Date().toISOString(),
      },
      findings: [
        {
          title: document.getElementById('sf-title').value.trim(),
          severity: document.getElementById('sf-severity').value,
          location: document.getElementById('sf-location').value.trim(),
          expected: document.getElementById('sf-expected').value.trim(),
          actual: document.getElementById('sf-actual').value.trim(),
          evidence: document.getElementById('sf-evidence').value.trim(),
          repro_steps: reproSteps,
          suggested_fix: document.getElementById('sf-fix').value.trim(),
        },
      ],
    };

    const jsonStr = JSON.stringify(payload, null, 2);
    payloadArea.value = jsonStr;
    submitPayload(jsonStr);
  });
})();
