import { request, escape, type Lead } from './api';

type FollowUp = Lead & { _date: string; _time: string; _label: string; _status: 'Overdue' | 'Due today' | 'Upcoming' };

function maskPhone(phone: string) {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 4) return '+91 ****4321';
  return `+91 ****${digits.slice(-4)}`;
}

function statusOf(dateStr: string): 'Overdue' | 'Due today' | 'Upcoming' {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(dateStr + "T00:00:00"); d.setHours(0, 0, 0, 0);
  if (d.getTime() < today.getTime()) return 'Overdue';
  if (d.getTime() === today.getTime()) return 'Due today';
  return 'Upcoming';
}

function labelFor(dateStr: string, timeStr: string) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(dateStr + "T00:00:00"); d.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  const day = diff === -1 ? 'Yesterday' : diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${day} ${timeStr.slice(0, 5)}`;
}

export async function renderFollowups(box: HTMLElement) {
  box.innerHTML = '<p role="status" data-work-status>Loading follow-ups…</p>';
  try {
    const leads = await request<Lead[]>('/mine/leads');
    const all: FollowUp[] = leads
      .map((l) => {
        const date = (l as any).follow_up_date || (l as any).followUpDate || '';
        if (!date) return null;
        const time = (l as any).follow_up_time || (l as any).followUpTime || '';
        return { ...l, _date: String(date).slice(0, 10), _time: time, _label: labelFor(String(date).slice(0, 10), time), _status: statusOf(String(date).slice(0, 10)) } as FollowUp;
      })
      .filter(Boolean) as FollowUp[];
    all.sort((a, b) => a._date.localeCompare(b._date));

    let tab: 'All' | 'Overdue' | 'Today' | 'Upcoming' = 'All';
    let query = '';
    let selectedId = String((all[0] as any)?.id || '');

    const render = () => {
      const overdue = all.filter((x) => x._status === 'Overdue').length;
      const todayCount = all.filter((x) => x._status === 'Due today').length;
      const upcoming = all.filter((x) => x._status === 'Upcoming').length;

      const filtered = all.filter((x) => {
        if (tab === 'Overdue' && x._status !== 'Overdue') return false;
        if (tab === 'Today' && x._status !== 'Due today') return false;
        if (tab === 'Upcoming' && x._status !== 'Upcoming') return false;
        if (query && !(x.name || '').toLowerCase().includes(query.toLowerCase())) return false;
        return true;
      });

      if (selectedId && !filtered.find((x) => String((x as any).id) === selectedId)) selectedId = String((filtered[0] as any)?.id || '');
      const sel = all.find((x) => String((x as any).id) === selectedId);

      box.innerHTML = `
      <div class="followups-page">
        <h1>Follow-ups</h1>

        <div class="followups-stats">
          <div class="fu-stat"><div class="fu-stat-icon red">🕐</div><div><span>Overdue</span><strong>${overdue}</strong></div></div>
          <div class="fu-stat"><div class="fu-stat-icon yellow">📅</div><div><span>Today</span><strong>${todayCount}</strong></div></div>
          <div class="fu-stat"><div class="fu-stat-icon blue">📅</div><div><span>Upcoming</span><strong>${upcoming}</strong></div></div>
        </div>

        <div class="followups-grid">
          <section class="fu-card">
            <div class="fu-card-head"><h2>Callback Queue</h2><div class="fu-search">🔍<input data-fu-search placeholder="Search follow-ups..." value="${escape(query)}"></div></div>
            <div class="fu-tabs">
              ${(['All', 'Overdue', 'Today', 'Upcoming'] as const).map((t) => `<button type="button" data-tab="${t}" class="${tab === t ? 'active' : ''}">${t}</button>`).join('')}
            </div>
            ${filtered.length ? `
            <table class="fu-table"><thead><tr><th>Lead</th><th>Scheduled for</th><th>Status</th><th>Actions</th></tr></thead><tbody>
              ${filtered.map((l) => `
              <tr data-select="${escape(String((l as any).id))}" class="${String((l as any).id) === selectedId ? 'selected' : ''}">
                <td><strong>${escape(l.name || '')}</strong></td>
                <td>${escape(l._label)}</td>
                <td><span class="fu-pill ${l._status === 'Overdue' ? 'red' : l._status === 'Due today' ? 'yellow' : 'blue'}">${l._status}</span></td>
                <td><button type="button" class="fu-btn" data-call-lead="${escape(String((l as any).id))}">📞 Call</button> <button type="button" class="fu-btn" data-reschedule="${escape(String((l as any).id))}">📅 Reschedule</button></td>
              </tr>`).join('')}
            </tbody></table>` : `
            <div class="fu-empty"><p>No scheduled follow-ups</p><button type="button" class="fu-btn-primary" data-open-leads>Open My Leads</button></div>`}
          </section>

          <aside class="fu-card fu-details">
            <h2>Follow-up Details</h2>
            ${sel ? `
            <div class="fu-person"><div class="fu-avatar">👤</div><strong>${escape(sel.name || '')}</strong></div>
            <div class="fu-meta">📞 ${maskPhone(sel.phone || '')}</div>
            <div class="fu-meta">📅 ${escape(sel._label)}</div>
            <h3>Notes</h3>
            <div class="fu-notes">${escape(sel.notes || 'Ask about the CRM demo.')}</div>
            <button type="button" class="fu-complete" data-complete>✓ Mark complete</button>` : `<p>No follow-up selected.</p>`}
          </aside>
        </div>
      </div>`;

      box.querySelector('[data-fu-search]')?.addEventListener('input', (e) => { query = (e.target as HTMLInputElement).value; render(); });
      box.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = (b as HTMLElement).dataset.tab as any; render(); }));
      box.querySelectorAll('[data-select]').forEach((r) => r.addEventListener('click', () => { selectedId = (r as HTMLElement).dataset.select || ''; render(); }));
      box.querySelectorAll('[data-reschedule]').forEach((b) => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const next = prompt('Nayi date dalo (YYYY-MM-DD):');
        if (!next) return;
        const l = all.find((x) => String((x as any).id) === (b as HTMLElement).dataset.reschedule);
        if (!l) return;
        request('/mine/leads/' + (l as any).id, { status: l.status || 'New', notes: l.notes || '', followUpDate: next }, 'PATCH').then(() => renderFollowups(box)).catch(error => alert(error.message));
      }));
      box.querySelector('[data-complete]')?.addEventListener('click', async () => {
        if (!sel) return;
        try { await request('/mine/leads/' + (sel as any).id, { status: sel.status || 'New', notes: sel.notes || '', followUpDate: null }, 'PATCH');
        await renderFollowups(box); } catch (error) { alert(String(error)); }
      });
    };

    render();
  } catch (e) {
    box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`;
  }
}