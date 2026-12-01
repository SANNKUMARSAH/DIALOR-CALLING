import { request, escape, type Lead, type Task } from './api';

export async function renderMyWork(box: HTMLElement) {
  box.innerHTML = '<p role="status" data-work-status>Loading…</p>';
  try {
    const [leads, tasks] = await Promise.all([
      request<Lead[]>('/mine/leads'), request<Task[]>('/mine/tasks')
    ]);
    leads.forEach(l => { l.follow_up_date = l.follow_up_date || l.followUpDate || ''; });
    const ups = leads.filter(l => l.follow_up_date);
    box.innerHTML = `
      <p role="status" data-work-status></p>
      <div class="employee-overview">
        <div><span class="ws-stat-icon">👥</span><div><span>Assigned leads</span><strong>${leads.length}</strong></div></div>
        <div><span class="ws-stat-icon">☑️</span><div><span>Open tasks</span><strong>${tasks.filter(t => t.status !== 'Completed').length}</strong></div></div>
        <div><span class="ws-stat-icon">📅</span><div><span>Follow-ups today</span><strong>${ups.length}</strong></div></div>
      </div>
      <section class="employee-card"><h2>Today</h2>
        <p>Assigned leads: <b>${leads.length}</b> · Open tasks: <b>${tasks.filter(t => t.status !== 'Completed').length}</b> · Follow-ups: <b>${ups.length}</b></p>
        <p class="ws-muted">Kaam karne ke liye left se My Leads / My Tasks / Follow-ups dabao.</p>
      </section>`;
  } catch (e) { box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`; }
}