import { request, escape, bindForms, type Lead, type Call } from './api';
function fmtDate(iso: string) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function fmtDuration(c: any) {
  const s = c.duration_seconds ?? c.durationSec ?? c.duration;
  if (s === undefined || s === null || s === '') return '-';
  if (typeof s === 'string' && s.includes(':')) return s;
  const n = Number(s);
  if (!n) return '-';
  const m = String(Math.floor(n / 60)).padStart(2, '0');
  const sec = String(n % 60).padStart(2, '0');
  return `${m}:${sec}`;
}

function normDir(c: any) {
  const d = String(c.direction || c.type || 'Outgoing').toLowerCase();
  if (d.includes('in')) return 'Incoming';
  if (d.includes('miss')) return 'Missed';
  return 'Outgoing';
}

function dirIcon(dir: string) {
  if (dir === 'Incoming') return '↙';
  if (dir === 'Missed') return '↘';
  return '↗';
}

function dirClass(dir: string) {
  if (dir === 'Incoming') return 'green';
  if (dir === 'Missed') return 'red';
  return 'blue';
}

export async function renderCallHistory(box: HTMLElement, onSaved: () => void) {
  box.innerHTML = '<p role="status" data-work-status>Loading calls…</p>';
  try {
    const [leads, calls] = await Promise.all([request<Lead[]>('/mine/leads'), request<Call[]>('/mine/calls')]);

    let query = '';
    let dirFilter = 'All';
    let dateFilter = 'All';
    let selectedId = String((calls[0] as any)?.id || '');

    const render = () => {
      const filtered = (calls as any[]).filter((c) => {
        const name = c.customer_name || c.lead_name || c.leadName || leads.find((l) => String((l as any).id) === String(c.lead_id || c.leadId))?.name || '';
        if (query && !name.toLowerCase().includes(query.toLowerCase())) return false;
        if (dirFilter !== 'All' && normDir(c) !== dirFilter) return false;
        if (dateFilter !== 'All') {
          const d = new Date(c.called_at || c.created_at || c.createdAt || '');
          if (dateFilter === 'Jan 2025' && !(d.getMonth() === 0 && d.getFullYear() === 2025)) return false;
        }
        return true;
      });
      if (selectedId && !filtered.find((c) => String((c as any).id) === selectedId)) selectedId = String((filtered[0] as any)?.id || '');
      const sel: any = (calls as any[]).find((c) => String((c as any).id) === selectedId);
      const selName = sel ? (sel.customer_name || sel.lead_name || sel.leadName || leads.find((l) => String((l as any).id) === String(sel.lead_id || sel.leadId))?.name || '') : '';
      const selDir = sel ? normDir(sel) : '';
      const selOutcome = sel ? (sel.outcome || sel.disposition || '') : '';

      box.innerHTML = `
      <div class="history-page">
<div class="history-head">
  <div><button type="button" class="ch-refresh" data-refresh-history>⟳ Refresh</button></div>
</div>

     

        <div class="history-grid">
          <section class="history-card">
            <div class="history-filters">
              <div class="history-search">🔍<input data-history-search placeholder="Search leads..." value="${escape(query)}"></div>
              <select data-dir-filter><option value="All">All directions</option><option value="Outgoing">Outgoing</option><option value="Incoming">Incoming</option><option value="Missed">Missed</option></select>
              <select data-date-filter><option value="All">Jan 1, 2025 – Jan 31, 2025</option><option value="Jan 2025">Jan 2025</option></select>
            </div>
            ${filtered.length ? `
            <table class="history-table"><thead><tr><th>Lead</th><th>Direction</th><th>Date & time</th><th>Duration</th><th>Outcome</th></tr></thead><tbody>
              ${filtered.map((c) => {
                const name = c.customer_name || c.lead_name || c.leadName || leads.find((l) => String((l as any).id) === String(c.lead_id || c.leadId))?.name || '';
                const dir = normDir(c);
                const out = c.outcome || c.disposition || '';
                return `<tr data-select="${escape(String((c as any).id))}" class="${String((c as any).id) === selectedId ? 'selected' : ''}">
                  <td><strong>${escape(name)}</strong></td>
                  <td><span class="dir ${dirClass(dir)}">${dirIcon(dir)}</span> ${dir}</td>
                  <td>${escape(fmtDate(c.called_at || c.created_at || c.createdAt || ''))}</td>
                  <td>${escape(fmtDuration(c))}</td>
                  <td><span class="outcome-pill ${out === 'Interested' ? 'blue' : 'grey'}">${escape(out || '-')}</span></td>
                </tr>`;
              }).join('')}
            </tbody></table>` : `<div class="history-empty"><p>No calls yet.</p></div>`}
          </section>

          <aside class="history-card history-details">
            <h2>Call details</h2>
            ${sel ? `
            <div class="detail-row"><span>👤 Lead</span><strong>${escape(selName)}</strong></div>
            <div class="detail-row"><span>↗ Direction</span><strong>${selDir}</strong></div>
            <div class="detail-row"><span>📅 Date & time</span><strong>${escape(fmtDate(sel.called_at || sel.created_at || sel.createdAt || ''))}</strong></div>
            <div class="detail-row"><span>🕐 Duration</span><strong>${escape(fmtDuration(sel))}</strong></div>
            <div class="detail-row"><span>🏷️ Outcome</span><strong><span class="outcome-pill ${selOutcome === 'Interested' ? 'blue' : 'grey'}">${escape(selOutcome || '-')}</span></strong></div>
            <h3>Note</h3>
            <p class="detail-note">${escape(sel.notes || sel.note || 'No note.')}</p>
            <button type="button" class="ch-callback" data-call-lead="${escape(sel.lead_id || sel.leadId || '')}" ${sel.lead_id || sel.leadId ? '' : 'disabled'}>📞 Call back</button>` : `<p>No call selected.</p>`}
          </aside>
        </div>
        <p role="status" data-work-status></p>
      </div>`;

      bindForms(box, onSaved);
      box.querySelector('[data-history-search]')?.addEventListener('input', (e) => { query = (e.target as HTMLInputElement).value; render(); });
      box.querySelector('[data-dir-filter]')?.addEventListener('change', (e) => { dirFilter = (e.target as HTMLSelectElement).value; render(); });
      box.querySelector('[data-date-filter]')?.addEventListener('change', (e) => { dateFilter = (e.target as HTMLSelectElement).value; render(); });
    
      box.querySelectorAll('[data-select]').forEach((r) => r.addEventListener('click', () => { selectedId = (r as HTMLElement).dataset.select || ''; render(); }));
      box.querySelector('[data-refresh-history]')?.addEventListener('click', () => renderCallHistory(box, onSaved));

    };

    render();
  } catch (e) {
    box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`;
  }
}