(() => {
  'use strict';

  const VALID_STATUSES = ['open', 'verified', 'false_positive', 'fixed'];
  const PROJECT_SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;

  const authForm = document.getElementById('auth-form');
  const adminPassInput = document.getElementById('admin-pass');
  const unlockBtn = document.getElementById('unlock-btn');
  const lockBtn = document.getElementById('lock-btn');
  const statusBanner = document.getElementById('status-banner');
  const controlsPanel = document.getElementById('controls-panel');
  const resultsPanel = document.getElementById('results-panel');
  const filterProject = document.getElementById('filter-project');
  const filterSeverity = document.getElementById('filter-severity');
  const filterStatus = document.getElementById('filter-status');
  const refreshBtn = document.getElementById('refresh-btn');
  const exportMdBtn = document.getElementById('export-md-btn');
  const exportJsonBtn = document.getElementById('export-json-btn');
  const summaryLine = document.getElementById('summary-line');
  const findingsRoot = document.getElementById('findings-root');

  const aiPanel = document.getElementById('ai-link-panel');
  const aiStatus = document.getElementById('ai-link-status');
  const aiCreate = document.getElementById('ai-link-create');
  const aiRevoke = document.getElementById('ai-link-revoke');
  const aiWrap = document.getElementById('ai-prompt-wrap');
  const aiPrompt = document.getElementById('ai-prompt');
  let aiActive = false;
  let aiBusy = false;

  let adminToken = '';
  let isBusy = false;

  function setStatus(message, kind) {
    statusBanner.textContent = message;
    statusBanner.classList.remove('is-ok', 'is-error');
    if (kind === 'ok') {
      statusBanner.classList.add('is-ok');
    } else if (kind === 'error') {
      statusBanner.classList.add('is-error');
    }
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  async function changeAiLink(action) {
    if (!adminToken || aiBusy) return;
    if (action === 'create' && aiActive && !window.confirm('Buat link baru? Link tetap sebelumnya tidak bisa dipakai lagi.')) return;
    if (action === 'revoke' && !window.confirm('Cabut link tetap AI sekarang?')) return;
    const session = adminToken;
    aiBusy = true;
    aiCreate.disabled = aiRevoke.disabled = true;
    try {
      const res = await fetch('/api/audit/task-links', {
        method: 'POST', cache: 'no-store',
        headers: {'Authorization': 'Bearer ' + session, 'Content-Type': 'application/json'},
        body: JSON.stringify({action}),
      });
      const data = await res.json();
      if (adminToken !== session) return;
      if (!res.ok) throw new Error(data.error || 'Perubahan gagal');
      aiActive = data.active === true;
      aiCreate.textContent = aiActive ? 'Ganti link tetap' : 'Buat link tetap';
      aiStatus.textContent = aiActive ? 'Link tetap aktif sampai kamu cabut atau ganti.' : 'Belum ada link tetap aktif.';
      if (action === 'revoke') { aiPrompt.value = ''; aiWrap.hidden = true; }
      if (action === 'create' && /^p1\.[a-f0-9]{64}$/.test(data.token || '')) {
        const url = new URL('/audit-drop/',location.origin);
        url.hash = 'task=' + data.token;
        aiPrompt.value = [
          'Audit repo Etalase di https://github.com/Luciansvon/Etalase-Bima-Web-Audit secara read-only. Fokus UI, navigasi, link unduhan, dokumentasi, performa, dan kualitas kode. Jangan ubah repo atau jalankan patch.',
          'Setelah selesai, buka link kirim laporan ini dengan browser Task: ' + url.href,
          'Isi Audit JSON Payload seperti contoh di halaman. project etalase-bima, audit_round 1, maksimal 15 temuan, tanpa repro_steps. Kategori: ui, accessibility, navigation, download, maintenance, documentation, performance, code-quality, atau logic. Sertakan bukti dan saran atau potongan perbaikan di suggested_fix.',
          'Jika sudah ada perbaikan kecil yang cocok dijadikan PR, isi suggested_fix dengan ETALASE_PATCH_V1 lalu JSON berisi path, base_sha (Git blob SHA), before, dan after. File yang didukung: src/index.template.html, dist/style-v5.css, dist/rak.css, README.md, AUDIT.md. Kalau belum ada patch yang valid, kirim saran biasa untuk Issue.',
          'Klik Validate & Submit Audit JSON. Berhenti setelah muncul receipt AUD-… dan berikan nomornya. Jika tidak ada temuan, tidak perlu submit.'
        ].join('\n\n');
        aiWrap.hidden = false;
      }
    } catch (err) {
      if(adminToken === session) aiStatus.textContent = 'Link belum bisa diproses: ' + err.message;
    } finally {
      aiBusy = false;
      if (adminToken === session) { aiCreate.disabled = false; aiRevoke.disabled = !aiActive; }
    }
  }
  aiCreate.addEventListener('click', () => changeAiLink('create'));
  aiRevoke.addEventListener('click', () => changeAiLink('revoke'));
  document.getElementById('ai-prompt-copy').addEventListener('click', async () => {
    if (!aiPrompt.value || !adminToken) return;
    try { await navigator.clipboard.writeText(aiPrompt.value); aiStatus.textContent = 'Prompt Gemini tersalin.'; }
    catch { aiPrompt.select(); aiStatus.textContent = 'Pilih Ctrl+C untuk menyalin prompt.'; }
  });

  function lockInbox(reason) {
    adminToken = '';
    adminPassInput.value = '';
    controlsPanel.hidden = true;
    aiPanel.hidden = true;
    aiWrap.hidden = true;
    aiPrompt.value = '';
    aiStatus.textContent = '';
    aiCreate.disabled = aiRevoke.disabled = true;
    aiActive = false;
    resultsPanel.hidden = true;
    lockBtn.disabled = true;
    summaryLine.textContent = '0 findings';
    clearChildren(findingsRoot);
    setStatus(reason || 'Locked. Admin passcode cleared from memory.', null);
  }

  function buildFilterQuery(extraParams) {
    const params = new URLSearchParams();
    const project = filterProject.value.trim().toLowerCase();
    const severity = filterSeverity.value;
    const status = filterStatus.value;

    if (project) {
      if (!PROJECT_SLUG_RE.test(project)) {
        throw new Error('Project slug must match ^[a-z0-9][a-z0-9._-]{0,63}$');
      }
      params.set('project', project);
    }
    if (severity && severity !== 'ALL') {
      params.set('severity', severity);
    }
    if (status && status !== 'all') {
      params.set('status', status);
    }
    if (extraParams) {
      for (const [k, v] of Object.entries(extraParams)) {
        params.set(k, v);
      }
    }
    return params;
  }

  function createDetailPre(labelText, valueText) {
    const block = document.createElement('div');
    block.className = 'detail-block';

    const label = document.createElement('p');
    label.className = 'detail-label';
    label.textContent = labelText;

    const pre = document.createElement('pre');
    pre.className = 'detail-pre';
    pre.textContent = valueText || '(empty)';

    block.appendChild(label);
    block.appendChild(pre);
    return block;
  }

  async function updateFindingStatus(findingId, nextStatus, selectEl, previousStatus) {
    if (!adminToken) {
      lockInbox('Session locked. Please unlock again.');
      return;
    }

    selectEl.disabled = true;
    setStatus(`Updating finding ${findingId} to "${nextStatus}"...`, null);

    try {
      const response = await fetch('/api/audit/findings', {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: findingId, status: nextStatus }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 429) {
        lockInbox(data.error || `HTTP ${response.status}: Admin session rejected.`);
        return;
      }

      if (!response.ok) {
        selectEl.value = previousStatus;
        setStatus(data.error || `Failed to update status (HTTP ${response.status}).`, 'error');
        return;
      }

      selectEl.dataset.prevStatus = nextStatus;
      setStatus(`Updated finding ${findingId} -> ${nextStatus}.`, 'ok');
    } catch (err) {
      selectEl.value = previousStatus;
      setStatus(`Network error updating finding: ${err.message}`, 'error');
    } finally {
      selectEl.disabled = false;
    }
  }

  function attachGithubReview(card, finding) {
    if (finding.project !== 'etalase-bima') return;
    const wrap = document.createElement('div');
    wrap.className = 'actions';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-secondary';
    button.textContent = 'Siapkan Issue / PR';
    const preview = document.createElement('div');
    const status = document.createElement('p');
    status.setAttribute('role','status');
    async function call(action,kind,review) {
      const current = adminToken;
      const res = await fetch('/api/audit/github',{
        method:'POST', cache:'no-store',
        headers:{Authorization:'Bearer '+current,'Content-Type':'application/json'},
        body:JSON.stringify({id:finding.id,action,kind,review}),
      });
      const data=await res.json();
      if(current!==adminToken || !card.isConnected) throw new Error('Inbox berubah. Buka ulang temuan.');
      if(!res.ok) throw new Error(data.error || 'GitHub belum merespons.');
      return data;
    }
    button.addEventListener('click',async()=>{
      button.disabled=true;
      preview.replaceChildren();
      try {
        const data=await call('preview');
        const label=data.kind==='draft_pr'?'draft PR':'Issue';
        status.textContent=label+' → '+data.repo+' (publik)';
        preview.append(createDetailPre('Judul',data.title),createDetailPre('Isi',data.body));
        if(data.patch)preview.append(createDetailPre('File',data.patch.path),createDetailPre('Sebelum',data.patch.before),createDetailPre('Sesudah',data.patch.after));
        if (!data.connected && data.kind==='issue') {
          const link=document.createElement('a');
          const href=new URL('https://github.com/'+data.repo+'/issues/new');
          href.search=new URLSearchParams({title:data.title,body:data.body.slice(0,3000)});
          link.href=href.href; link.target='_blank'; link.rel='noreferrer noopener'; link.textContent='Buka draf Issue di GitHub';
          preview.append(link);
        } else if (!data.connected) {
          status.textContent+=' · Koneksi GitHub diperlukan untuk membuka draft PR.';
        } else {
          const approve=document.createElement('button');
          approve.type='button';approve.className='btn-primary';approve.textContent='Terbitkan '+label;
          approve.addEventListener('click',async()=>{
            approve.disabled=true;
            try {
              const output=await call('publish',data.kind,data.review);
              const link=document.createElement('a');link.href=output.url;link.target='_blank';link.rel='noreferrer noopener';
              link.textContent='Lihat '+label+' di GitHub'; preview.replaceChildren(link);
              status.textContent=label+' sudah dibuat.';
            } catch(e) {status.textContent=e.message;}
          });
          preview.append(approve);
        }
      } catch(e) {status.textContent=e.message;}
      finally {button.disabled=false;}
    });
    wrap.append(button,status);card.append(wrap,preview);
  }
  function renderFindingCard(finding) {
    const card = document.createElement('article');
    card.className = 'finding-card';

    const top = document.createElement('div');
    top.className = 'finding-top';

    const badges = document.createElement('div');
    badges.className = 'finding-badges';

    const sevBadge = document.createElement('span');
    const sevLower = String(finding.severity || 'P2').toLowerCase();
    sevBadge.className = `badge badge-${sevLower}`;
    sevBadge.textContent = finding.severity || 'P2';
    badges.appendChild(sevBadge);

    const projectBadge = document.createElement('span');
    projectBadge.className = 'badge';
    projectBadge.textContent = finding.project || 'unknown';
    badges.appendChild(projectBadge);

    const catBadge = document.createElement('span');
    catBadge.className = 'badge';
    catBadge.textContent = finding.category || 'logic';
    badges.appendChild(catBadge);

    const seenBadge = document.createElement('span');
    seenBadge.className = 'badge';
    seenBadge.textContent = `seen x${finding.seen_count ?? 1} (R${finding.first_round ?? 1}-R${finding.last_round ?? 1})`;
    badges.appendChild(seenBadge);

    const triageWrap = document.createElement('div');
    triageWrap.className = 'triage-control';

    const selectId = `status-${finding.id}`;
    const selectLabel = document.createElement('label');
    selectLabel.setAttribute('for', selectId);
    selectLabel.textContent = 'Status';

    const selectEl = document.createElement('select');
    selectEl.id = selectId;
    selectEl.className = 'triage-select';

    for (const st of VALID_STATUSES) {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st;
      if (st === finding.status) {
        opt.selected = true;
      }
      selectEl.appendChild(opt);
    }
    selectEl.dataset.prevStatus = finding.status || 'open';

    selectEl.addEventListener('change', () => {
      const prev = selectEl.dataset.prevStatus || 'open';
      const next = selectEl.value;
      if (next !== prev) {
        updateFindingStatus(finding.id, next, selectEl, prev);
      }
    });

    triageWrap.appendChild(selectLabel);
    triageWrap.appendChild(selectEl);

    top.appendChild(badges);
    top.appendChild(triageWrap);
    card.appendChild(top);

    const title = document.createElement('h3');
    title.className = 'finding-title';
    title.textContent = finding.local_id ? `[${finding.local_id}] ${finding.title}` : finding.title;
    card.appendChild(title);

    const meta = document.createElement('p');
    meta.className = 'finding-meta';
    meta.textContent = `Location: ${finding.location || '(none)'} | Confidence: ${finding.confidence || 'medium'} | ID: ${finding.id}`;
    card.appendChild(meta);

    const details = document.createElement('details');
    details.className = 'finding-details';

    const summary = document.createElement('summary');
    summary.textContent = 'Inspect Evidence, Repro Steps & Suggested Fix';
    details.appendChild(summary);

    let reproSteps = [];
    if (Array.isArray(finding.repro_steps)) {
      reproSteps = finding.repro_steps;
    } else if (typeof finding.repro_steps === 'string' && finding.repro_steps.trim()) {
      try {
        const parsed = JSON.parse(finding.repro_steps);
        if (Array.isArray(parsed)) reproSteps = parsed;
      } catch (_) {
        reproSteps = [finding.repro_steps];
      }
    }

    if (reproSteps.length > 0) {
      const reproBlock = document.createElement('div');
      reproBlock.className = 'detail-block';

      const reproLabel = document.createElement('p');
      reproLabel.className = 'detail-label';
      reproLabel.textContent = 'Repro Steps';
      reproBlock.appendChild(reproLabel);

      const ol = document.createElement('ol');
      ol.className = 'detail-list';
      for (const step of reproSteps) {
        const li = document.createElement('li');
        li.textContent = String(step);
        ol.appendChild(li);
      }
      reproBlock.appendChild(ol);
      details.appendChild(reproBlock);
    }

    details.appendChild(createDetailPre('Expected', finding.expected));
    details.appendChild(createDetailPre('Actual', finding.actual));
    details.appendChild(createDetailPre('Evidence', finding.evidence));
    if (finding.suggested_fix) {
      details.appendChild(createDetailPre('Suggested Fix', finding.suggested_fix));
    }

    card.appendChild(details);
    attachGithubReview(card,finding);
    return card;
  }

  async function loadFindings() {
    if (!adminToken || isBusy) return;

    let params;
    try {
      params = buildFilterQuery();
    } catch (err) {
      setStatus(err.message, 'error');
      return;
    }

    isBusy = true;
    unlockBtn.disabled = true;
    refreshBtn.disabled = true;
    setStatus('Loading findings...', null);

    try {
      const qs = params.toString();
      const url = qs ? `/api/audit/batches?${qs}` : '/api/audit/batches';
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${adminToken}`,
        },
      });

      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 429) {
        lockInbox(data.error || `HTTP ${response.status}: Unauthorized.`);
        return;
      }
      if (!response.ok) {
        setStatus(data.error || `HTTP ${response.status}: Could not load findings.`, 'error');
        return;
      }

      controlsPanel.hidden = false;
      if (aiPanel.hidden) {
        aiPanel.hidden = false;
        void changeAiLink('status');
      }
      resultsPanel.hidden = false;
      lockBtn.disabled = false;

      const findings = Array.isArray(data.findings) ? data.findings : [];
      const batches = Array.isArray(data.batches) ? data.batches : [];
      summaryLine.textContent = `${findings.length} finding(s) | ${batches.length} recent batch(es)`;

      clearChildren(findingsRoot);
      if (findings.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = 'No findings match the current filter.';
        findingsRoot.appendChild(empty);
      } else {
        for (const f of findings) {
          findingsRoot.appendChild(renderFindingCard(f));
        }
      }

      setStatus(`Unlocked. Loaded ${findings.length} finding(s).`, 'ok');
    } catch (err) {
      setStatus(`Network error: ${err.message}`, 'error');
    } finally {
      isBusy = false;
      unlockBtn.disabled = false;
      refreshBtn.disabled = false;
    }
  }

  async function downloadSafeExport(format) {
    if (!adminToken || isBusy) return;

    let params;
    try {
      params = buildFilterQuery({ format });
    } catch (err) {
      setStatus(err.message, 'error');
      return;
    }

    isBusy = true;
    exportMdBtn.disabled = true;
    exportJsonBtn.disabled = true;
    setStatus(`Preparing safe ${format.toUpperCase()} export...`, null);

    try {
      const response = await fetch(`/api/audit/export?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${adminToken}`,
        },
      });

      if (response.status === 401 || response.status === 429) {
        const errData = await response.json().catch(() => ({}));
        lockInbox(errData.error || `HTTP ${response.status}: Unauthorized.`);
        return;
      }
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        setStatus(errData.error || `Export failed (HTTP ${response.status}).`, 'error');
        return;
      }

      const content = await response.text();
      const rawProject = filterProject.value.trim().toLowerCase();
      const safeSlug = PROJECT_SLUG_RE.test(rawProject) ? rawProject : 'all-projects';
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `audit-${safeSlug}-${stamp}.${format}`;
      const mime = format === 'json' ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8';

      const blob = new Blob([content], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);

      setStatus(`Downloaded ${filename}.`, 'ok');
    } catch (err) {
      setStatus(`Export network error: ${err.message}`, 'error');
    } finally {
      isBusy = false;
      exportMdBtn.disabled = false;
      exportJsonBtn.disabled = false;
    }
  }

  authForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const candidate = adminPassInput.value.trim();
    if (!candidate) {
      setStatus('Please enter Admin Passcode.', 'error');
      return;
    }
    adminToken = candidate;
    adminPassInput.value = '';
    loadFindings();
  });

  lockBtn.addEventListener('click', () => {
    lockInbox('Locked. Admin passcode cleared from memory.');
  });

  refreshBtn.addEventListener('click', () => {
    loadFindings();
  });

  filterSeverity.addEventListener('change', () => {
    loadFindings();
  });

  filterStatus.addEventListener('change', () => {
    loadFindings();
  });

  exportMdBtn.addEventListener('click', () => {
    downloadSafeExport('md');
  });

  exportJsonBtn.addEventListener('click', () => {
    downloadSafeExport('json');
  });
})();
