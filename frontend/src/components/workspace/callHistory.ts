import { request, escape, options, bindForms, type Lead, type Call } from './api';

function history(calls: Call[]): string {
  return calls.map(c => {
    const d = new Date(c.called_at);
    return `<li><strong>${escape(c.customer_name || 'Unknown')}</strong><span>${escape(Number.isFinite(d.getTime()) ? d.toLocaleString('en-IN') : '—')} · ${escape(c.provider_status || c.disposition || 'Logged')}${c.duration_seconds != null ? ` · ${escape(c.duration_seconds)}s` : ''}</span>${c.notes ? `<span>${escape(c.notes)}</span>` : ''}</li>`;
  }).join('') || '<li>No call logs yet.</li>';
}

export async function renderCallHistory(box: HTMLElement, onSaved: () => void) {
  box.innerHTML = '<p role="status" data-work-status>Loading calls…</p>';
  try {
    const [leads, calls] = await Promise.all([request<Lead[]>('/mine/leads'), request<Call[]>('/mine/calls')]);
    box.innerHTML = `
      <p role="status" data-work-status></p>
      <section class="employee-card">
        <header class="employee-header"><h2>My Call History</h2><button type="button" data-refresh-history>Refresh</button></header>
        ${leads.length ? `
        <form class="card" data-path="/mine/calls" data-method="POST">
          <label>Lead <select name="leadId">${leads.map(l => `<option value="${escape(l.id)}">${escape(l.name)}</option>`).join('')}</select></label>
          <label>Disposition <select name="disposition">${options(['Interested', 'Not Interested', 'Follow-up Required', 'No Answer', 'Busy', 'Call Back Later'])}</select></label>
          <label>Notes <textarea name="notes" maxlength="10000"></textarea></label>
          <button type="submit" class="btn-primary">Save Call Log</button>
        </form>` : ''}
        <ul data-call-history>${history(calls)}</ul>
      </section>`;
    bindForms(box, onSaved);
    box.querySelector('[data-refresh-history]')?.addEventListener('click', async () => {
      const h = box.querySelector<HTMLElement>('[data-call-history]')!;
      h.innerHTML = history(await request<Call[]>('/mine/calls'));
    });
  } catch (e) { box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`; }
}