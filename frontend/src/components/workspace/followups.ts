import { request, escape, type Lead } from './api';

export async function renderFollowups(box: HTMLElement) {
  box.innerHTML = '<p role="status" data-work-status>Loading follow-ups…</p>';
  try {
    const leads = await request<Lead[]>('/mine/leads');
    leads.forEach(l => { l.follow_up_date = l.follow_up_date || l.followUpDate || ''; });
    const ups = leads.filter(l => l.follow_up_date).sort((a, b) => a.follow_up_date.localeCompare(b.follow_up_date));
    box.innerHTML = `
      <p role="status" data-work-status></p>
      <section class="employee-card"><h2>My Follow-ups</h2>
        <ul>${ups.map(l => `<li><b>${escape(l.follow_up_date)}</b> · ${escape(l.name)} · ${escape(l.phone)}${l.notes ? ` — ${escape(l.notes)}` : ''}</li>`).join('')
          || '<li>No scheduled follow-ups. My Leads me ja ke kisi Lead me Follow-up date daal ke Save karo.</li>'}</ul>
      </section>`;
  } catch (e) { box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`; }
}