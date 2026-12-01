import { request, escape, options, type Lead, type Call } from './api';

// Admin wale AI Voice Dialer jaisa hi — bas Employee ke assigned Leads pe chalega
export async function renderAiVoiceDialer(box: HTMLElement) {
  box.innerHTML = '<p role="status" data-work-status>Loading dialer…</p>';
  try {
    const [leads, calls] = await Promise.all([
      request<Lead[]>('/mine/leads'), request<Call[]>('/mine/calls')
    ]);
    leads.forEach(l => { l.follow_up_date = l.follow_up_date || l.followUpDate || ''; });
    const first = leads[0];

    box.innerHTML = `
      <p role="status" data-work-status></p>
      <section class="employee-card"><h2>🎙 AI Voice Dialer</h2>
        <label>Assigned lead
          <select name="leadId" data-dialer-lead>${leads.map(l => `<option value="${escape(l.id)}">${escape(l.name)} — ${escape(l.phone)}</option>`).join('') || '<option value="">No lead assigned</option>'}</select>
        </label>
        <h3 data-dialer-name>${escape(first?.name || 'No lead assigned')}</h3>
        <p data-dialer-phone style="font-size:22px;font-weight:800;">${escape(first?.phone || '—')}</p>
        <p data-dialer-state>● Ready to dial</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn-primary" data-start-call${!first ? ' disabled' : ''}>📞 Start call</button>
          <button type="button" data-hangup disabled>📵 Hang up</button>
          <button type="button" data-mute disabled>🔇 Mute</button>
        </div>
        <p class="ws-muted">Twilio number aane tak ye Simulation me chalega — Call History me log ban jayega.</p>
      </section>

      <section class="employee-card"><h2>Call Disposition</h2>
        <form class="card" data-dialer-call-form data-path="/mine/calls" data-method="POST">
          <label>Lead <select name="leadId" data-disp-lead>${leads.map(l => `<option value="${escape(l.id)}">${escape(l.name)}</option>`).join('')}</select></label>
          <label>Disposition <select name="disposition">${options(['Interested', 'Not Interested', 'Follow-up Required', 'No Answer', 'Busy', 'Call Back Later'])}</select></label>
          <label>Notes <textarea name="notes" maxlength="10000"></textarea></label>
          <button type="submit" class="btn-primary">Save Call Log</button>
        </form>
      </section>

      <section class="employee-card"><h2>Follow-up Details</h2>
        ${first ? `
        <form class="card" data-dialer-followup-form data-path="/mine/leads/${escape(first.id)}" data-method="PATCH">
          <p data-fu-info><b>${escape(first.name)}</b> · ${escape(first.phone)}</p>
          <label>Status <select name="status">${options(['New', 'Contacted', 'Interested', 'Follow-up', 'Lost'], first.status)}</select></label>
          <label>Follow-up <input name="followUpDate" type="date" value="${escape(first.follow_up_date)}"></label>
          <label>Notes <textarea name="notes" maxlength="10000">${escape(first.notes)}</textarea></label>
          <button type="submit" class="btn-primary">Save Follow-up</button>
        </form>` : '<p>No assigned lead. Admin se Lead assign karwao.</p>'}
      </section>

      <section class="employee-card"><h2>Recent Call History</h2>
        <ul data-dialer-history>${renderHistory(calls.slice(0, 10))}</ul>
      </section>`;

    const statusEl = box.querySelector<HTMLElement>('[data-work-status]')!;
    const leadSel = box.querySelector<HTMLSelectElement>('[data-dialer-lead]')!;
    const nameEl = box.querySelector<HTMLElement>('[data-dialer-name]')!;
    const phoneEl = box.querySelector<HTMLElement>('[data-dialer-phone]')!;
    const stateEl = box.querySelector<HTMLElement>('[data-dialer-state]')!;
    const startBtn = box.querySelector<HTMLButtonElement>('[data-start-call]')!;
    const hangBtn = box.querySelector<HTMLButtonElement>('[data-hangup]')!;
    const muteBtn = box.querySelector<HTMLButtonElement>('[data-mute]')!;
    const historyEl = box.querySelector<HTMLElement>('[data-dialer-history]')!;
    const callForm = box.querySelector<HTMLFormElement>('[data-dialer-call-form]')!;
    const followupForm = box.querySelector<HTMLFormElement>('[data-dialer-followup-form]');
    const dispLeadSel = box.querySelector<HTMLSelectElement>('[data-disp-lead]');
    let muted = false;
    let calling = false;

    const currentLead = () => leads.find(l => l.id === leadSel.value) ?? leads[0];

    // Sync lead selection → name, phone display + followup form
    leadSel.addEventListener('change', () => {
      const l = currentLead();
      nameEl.textContent = l?.name || 'No lead assigned';
      phoneEl.textContent = l?.phone || '—';
      // Sync disposition form lead
      if (dispLeadSel) dispLeadSel.value = leadSel.value;
      // Update followup form action + displayed info
      if (followupForm && l) {
        followupForm.dataset.path = `/mine/leads/${l.id}`;
        const fuInfo = followupForm.querySelector('[data-fu-info]');
        if (fuInfo) fuInfo.innerHTML = `<b>${escape(l.name)}</b> · ${escape(l.phone)}`;
        const statusSel = followupForm.querySelector<HTMLSelectElement>('select[name="status"]');
        if (statusSel) statusSel.value = l.status || 'New';
        const dateInput = followupForm.querySelector<HTMLInputElement>('input[name="followUpDate"]');
        if (dateInput) dateInput.value = l.follow_up_date || '';
        const notesArea = followupForm.querySelector<HTMLTextAreaElement>('textarea[name="notes"]');
        if (notesArea) notesArea.value = l.notes || '';
      }
    });

    startBtn.addEventListener('click', async () => {
      const l = currentLead();
      if (!l || calling) return;
      calling = true;
      startBtn.disabled = true; hangBtn.disabled = false; muteBtn.disabled = false;
      stateEl.textContent = '● Calling…';
      try {
        const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');
        const res = await fetch(`${base}/api/voice/call`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem('dialorWorkspaceToken')}` },
          body: JSON.stringify({ leadId: l.id, to: l.phone })
        });
        const r = await res.json().catch(() => null);
        if (!res.ok || !r?.success) throw new Error(r?.message || 'Call failed.');
        stateEl.textContent = r.data?.simulated
          ? '● Live calling is awaiting provider setup. Log saved.'
          : '● Call connected';
        statusEl.textContent = r.data?.simulated
          ? 'Simulation logged. Hang up dabane pe done.'
          : 'Call started. Hang up dabane pe khatam hogi.';
        // Refresh history
        const freshCalls = await request<Call[]>('/mine/calls');
        historyEl.innerHTML = renderHistory(freshCalls.slice(0, 10));
      } catch (e) {
        stateEl.textContent = '● Ready to dial';
        statusEl.textContent = e instanceof Error ? e.message : 'Call failed.';
        calling = false; startBtn.disabled = false; hangBtn.disabled = true; muteBtn.disabled = true;
      }
    });

    hangBtn.addEventListener('click', () => {
      calling = false; muted = false;
      startBtn.disabled = false; hangBtn.disabled = true; muteBtn.disabled = true;
      muteBtn.textContent = '🔇 Mute';
      stateEl.textContent = '● Call ended';
      statusEl.textContent = 'Call ended. Disposition daal ke Save Call Log daba de.';
    });

    muteBtn.addEventListener('click', () => {
      muted = !muted;
      muteBtn.textContent = muted ? '🔊 Unmute' : '🔇 Mute';
      statusEl.textContent = muted ? 'Muted.' : 'Unmuted.';
    });

    // Call Disposition form submit
    if (callForm) {
      callForm.addEventListener('submit', async e => {
        e.preventDefault();
        e.stopPropagation();
        const btn = callForm.querySelector<HTMLButtonElement>('button');
        if (!btn || btn.disabled) return;
        btn.disabled = true;
        try {
          const fields = new FormData(callForm);
          await request(callForm.dataset.path!, Object.fromEntries(fields), 'POST');
          statusEl.textContent = 'Saved.';
          const freshCalls = await request<Call[]>('/mine/calls');
          historyEl.innerHTML = renderHistory(freshCalls.slice(0, 10));
        } catch (err) {
          statusEl.textContent = err instanceof Error ? err.message : 'Failed.';
        } finally { btn.disabled = false; }
      });
    }

    // Follow-up form submit
    if (followupForm) {
      followupForm.addEventListener('submit', async e => {
        e.preventDefault();
        e.stopPropagation();
        const btn = followupForm.querySelector<HTMLButtonElement>('button');
        if (!btn || btn.disabled) return;
        btn.disabled = true;
        try {
          const fields = new FormData(followupForm);
          const body: Record<string, string | null> = Object.fromEntries(fields) as Record<string, string>;
          if (fields.has('followUpDate')) body.followUpDate = fields.get('followUpDate') as string || null;
          await request(followupForm.dataset.path!, body, 'PATCH');
          statusEl.textContent = 'Saved.';
          // Update in-memory lead
          const l = leads.find(x => followupForm.dataset.path === `/mine/leads/${x.id}`);
          if (l) {
            l.status = String(body.status || l.status);
            l.notes = String(body.notes ?? l.notes);
            l.follow_up_date = String(body.followUpDate || '');
          }
        } catch (err) {
          statusEl.textContent = err instanceof Error ? err.message : 'Failed.';
        } finally { btn.disabled = false; }
      });
    }

  } catch (e) { box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`; }
}

// Sirf EK baar — dusri copy delete kar di hai
function renderHistory(calls: Call[]): string {
  return calls.map(c => {
    const d = new Date(c.called_at);
    return `<li><strong>${escape(c.customer_name || 'Unknown')}</strong><span>${escape(Number.isFinite(d.getTime()) ? d.toLocaleString('en-IN') : '—')} · ${escape(c.provider_status || c.disposition || 'Logged')}</span>${c.notes ? `<span>${escape(c.notes)}</span>` : ''}</li>`;
  }).join('') || '<li>No call logs yet.</li>';
}