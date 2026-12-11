import { request, escape, type Lead } from './api';

type LeadRow = Lead & {
  followUpDate?: string;
};

function maskPhone(phone: string): string {
  const p = (phone || '').replace(/\s/g, '');
  if (p.length < 6) return p;
  // +919084694321 -> +91••••4321
  return `${p.slice(0, 3)}••••${p.slice(-4)}`;
}

const STATUSES = ['New', 'Contacted', 'Interested', 'Follow-up', 'Lost'];

export async function renderMyLeads(box: HTMLElement, onSaved: () => void) {
  box.innerHTML = '<p role="status" data-work-status>Loading leads…</p>';
  try {
    const leads = await request<LeadRow[]>('/mine/leads');
    leads.forEach((l: any) => { l.follow_up_date = l.follow_up_date || l.followUpDate || ''; });

    let query = '';
    let statusFilter = 'All';
    let selectedId = String((leads[0] as any)?.id || '');
    let showAdd = false;

    const render = () => {
      const list = leads.filter((l) => {
        const okQ = !query || (l.name || '').toLowerCase().includes(query.toLowerCase()) || (l.phone || '').includes(query);
        const okS = statusFilter === 'All' || l.status === statusFilter;
        return okQ && okS;
      });
      const sel = list.find(lead => lead.id === selectedId) || list[0];
      selectedId = sel?.id || '';

      box.innerHTML = `
      <p role="status" data-work-status></p>
      <div class="myleads-head">
        <h1>My Leads</h1>
        <button class="btn-primary" data-add-lead>+ Add Lead</button>
      </div>

      <div class="myleads-layout">
        <section class="employee-card myleads-left">
          <div class="myleads-filters">
            <div class="myleads-search"><span>🔍</span><input data-search placeholder="Search leads" value="${escape(query)}"></div>
            <select data-status-filter>
              <option value="All">All statuses</option>
              ${STATUSES.map((s) => `<option value="${s}" ${statusFilter === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>

          <table class="myleads-table">
            <thead><tr><th>Lead</th><th>Status</th><th>Next follow-up</th><th>Action</th></tr></thead>
            <tbody>
            ${list.map((l) => `
              <tr data-select="${escape(String((l as any).id || ''))}" class="${String((l as any).id) === selectedId ? 'selected' : ''}">
                <td><strong>${escape(l.name || '')}</strong><br><span class="ws-muted">${escape(maskPhone(l.phone || ''))}</span></td>
                <td><span class="pill pill-blue">${escape(l.status || 'New')}</span></td>
                <td>${escape(l.follow_up_date ? l.follow_up_date.slice(0, 10) : '—')}</td>
                <td><button class="call-btn" data-call-lead="${escape(String((l as any).id || ''))}">📞 Call</button></td>
              </tr>`).join('') || `<tr><td colspan="4">No assigned leads.</td></tr>`}
            </tbody>
          </table>
        </section>

        <aside class="employee-card myleads-right">
          ${showAdd ? `
            <h2>Add Lead</h2>
            <label class="field">Name <input data-new-name placeholder="Full name"></label>
            <label class="field">Phone <input data-new-phone placeholder="+91..." type="tel"></label>
            <div class="detail-actions">
              <button class="btn-primary" data-save-new>Save Lead</button>
              <button class="btn-outline" data-cancel-new>Cancel</button>
            </div>
          ` : sel ? `
            <p class="ws-muted">Lead details</p>
            <h2>${escape(sel.name || '')}</h2>
            <p class="lead-phone">${escape(maskPhone(sel.phone || ''))}</p>

            <label class="field">Status
              <select data-edit-status>
                ${STATUSES.map((s) => `<option value="${s}" ${sel.status === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </label>

            <label class="field">Notes
              <textarea data-edit-notes rows="4" placeholder="Add notes...">${escape((sel as any).notes || '')}</textarea>
            </label>

            <label class="field">Next follow-up
              <input data-edit-followup type="date" value="${escape(sel.follow_up_date || '')}">
            </label>

            <div class="detail-actions">
              <button class="btn-primary" data-save-lead>Save Lead</button>
            </div>
          ` : `<p>No lead selected.</p>`}
        </aside>
      </div>`;

      // Search + filter
      box.querySelector('[data-search]')?.addEventListener('input', (e) => { const input = e.target as HTMLInputElement; query = input.value; const caret = input.selectionStart; render(); const next = box.querySelector<HTMLInputElement>('[data-search]'); next?.focus(); next?.setSelectionRange(caret, caret); });
      box.querySelector('[data-status-filter]')?.addEventListener('change', (e) => { statusFilter = (e.target as HTMLSelectElement).value; render(); });
      // Row select
      box.querySelectorAll('[data-select]').forEach((r) => r.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-call-lead]')) return;
        selectedId = (r as HTMLElement).dataset.select || ''; showAdd = false; render();
      }));
      // Add Lead
      box.querySelector('[data-add-lead]')?.addEventListener('click', () => { showAdd = true; render(); });
      box.querySelector('[data-cancel-new]')?.addEventListener('click', () => { showAdd = false; render(); });
      // Save new lead
      box.querySelector('[data-save-new]')?.addEventListener('click', async () => {
        const name = (box.querySelector('[data-new-name]') as HTMLInputElement)?.value.trim();
        const phone = (box.querySelector('[data-new-phone]') as HTMLInputElement)?.value.trim();
        if (!name || !phone) { alert('Name aur Phone dono bharo'); return; }
        try { await request('/mine/leads', { name, phone, status: 'New' }, 'POST');
        onSaved(); } catch (error) { box.querySelector('[data-work-status]')!.textContent = String(error); }
      });
      // Save existing lead
      box.querySelector('[data-save-lead]')?.addEventListener('click', async () => {
        if (!sel) return;
        const status = (box.querySelector('[data-edit-status]') as HTMLSelectElement)?.value;
        const notes = (box.querySelector('[data-edit-notes]') as HTMLTextAreaElement)?.value;
        const followUpDate = (box.querySelector('[data-edit-followup]') as HTMLInputElement)?.value;
        try { await request(`/mine/leads/${sel.id}`, { status, notes, followUpDate: followUpDate || null }, 'PATCH');
        onSaved(); } catch (error) { box.querySelector('[data-work-status]')!.textContent = String(error); }
      });
    };

    render();
  } catch (e) {
    box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`;
  }
}