import { request, escape, options, statusPill, bindForms, type Lead } from './api';

export async function renderMyLeads(box: HTMLElement, onSaved: () => void) {
  box.innerHTML = '<p role="status" data-work-status>Loading leads…</p>';
  try {
    const leads = await request<Lead[]>('/mine/leads');
    leads.forEach(l => { l.follow_up_date = l.follow_up_date || l.followUpDate || ''; });
    box.innerHTML = `
      <p role="status" data-work-status></p>
      <section class="employee-card"><h2>My Leads</h2>
        <form class="card" data-path="/mine/leads" data-method="POST">
          <label>Name <input name="name" maxlength="200" required></label>
          <label>Phone <input name="phone" type="tel" maxlength="19" required></label>
          <button type="submit" class="btn-primary">Add Lead</button>
        </form>
        <table class="ws-table">
          <thead><tr><th>Lead</th><th>Status</th><th>Next follow-up</th><th></th></tr></thead>
          <tbody>
          ${leads.map(l => `
            <tr><td><b>${escape(l.name)}</b><br/><span class="ws-muted">${escape(l.phone)}</span></td>
            <td>${statusPill(l.status)}</td><td>${escape(l.follow_up_date || '—')}</td>
            <td><button type="button" class="ws-call-btn" data-call-lead="${escape(l.id)}">📞</button></td></tr>`).join('')
            || '<tr><td colspan="4">No assigned leads.</td></tr>'}
          </tbody>
        </table>
        ${leads.map(l => `
        <form class="card" data-path="/mine/leads/${escape(l.id)}" data-method="PATCH">
          <h3>${escape(l.name)}</h3><p>${escape(l.phone)}</p>
          <label>Status <select name="status">${options(['New', 'Contacted', 'Interested', 'Follow-up', 'Lost'], l.status)}</select></label>
          <label>Notes <textarea name="notes" maxlength="10000">${escape(l.notes)}</textarea></label>
          <label>Follow-up <input name="followUpDate" type="date" value="${escape(l.follow_up_date)}"></label>
          <button type="submit" class="btn-primary">Save Lead</button>
        </form>`).join('')}
      </section>`;
    bindForms(box, onSaved);
  } catch (e) { box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`; }
}