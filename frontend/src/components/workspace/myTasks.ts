import { request, escape, type Task } from './api';

type TaskRow = Task & {
  lead_name?: string;
  leadName?: string;
  due_time?: string;
  dueTime?: string;
  notes?: string;
  priority?: string;
  status?: string;
  due_date?: string;
  description?: string;
  title?: string;
};

function fmtDue(t: TaskRow): string {
  const d = (t.due_date || '').slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const time = t.due_time || t.dueTime || '';
  // Supabase me time aise aata hai: 15:00:00 -> 3:00 PM
  let label = time;
  if (time) {
    const [h, m] = time.split(':').map(Number);
    const ap = h >= 12 ? 'PM' : 'AM';
    const hh = h % 12 === 0 ? 12 : h % 12;
    label = `${hh}:${String(m).padStart(2, '0')} ${ap}`;
  }
  if (d === today) return `Today, ${label || '—'}`;
  if (d === tomorrow) return `Tomorrow, ${label || '—'}`;
  return d ? `${d}${label ? `, ${label}` : ''}` : '—';
}

function isDone(t: TaskRow): boolean {
  return ['Completed', 'Complete', 'Done'].includes(String(t.status || ''));
}

export async function renderMyTasks(box: HTMLElement, onSaved: () => void) {
  box.innerHTML = '<p role="status" data-work-status>Loading tasks…</p>';
  try {
    const tasks = await request<TaskRow[]>('/mine/tasks');
    const open = tasks.filter((t) => !isDone(t));
    const today = new Date().toISOString().slice(0, 10);
    const dueToday = tasks.filter((t) => (t.due_date || '').slice(0, 10) === today && !isDone(t));
    const done = tasks.filter((t) => isDone(t));

    let tab: 'all' | 'today' | 'completed' = 'all';
    let query = '';
    let selectedId = String((tasks[0] as any)?.id || '');

    const render = () => {
      let list = tab === 'today' ? dueToday : tab === 'completed' ? done : tasks;
      if (query) {
        const q = query.toLowerCase();
        list = list.filter((t) => (t.title || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q));
      }
      const sel = tasks.find((t) => String((t as any).id) === selectedId) || tasks[0];
      if (sel) selectedId = String((sel as any).id || '');

      box.innerHTML = `
      <p role="status" data-work-status></p>
      <div class="mytasks-head"><h1>My Tasks</h1></div>

      <div class="mytasks-stats">
        <div class="ws-stat"><span class="ws-stat-icon">📋</span><div><span>Open tasks</span><strong>${open.length}</strong></div></div>
        <div class="ws-stat"><span class="ws-stat-icon">📅</span><div><span>Due today</span><strong>${dueToday.length}</strong></div></div>
        <div class="ws-stat"><span class="ws-stat-icon">✅</span><div><span>Completed</span><strong>${done.length}</strong></div></div>
      </div>

      <div class="mytasks-layout">
        <section class="employee-card mytasks-left">
          <div class="mytasks-tabs">
            <button data-tab="all" class="${tab === 'all' ? 'active' : ''}">All tasks</button>
            <button data-tab="today" class="${tab === 'today' ? 'active' : ''}">Today</button>
            <button data-tab="completed" class="${tab === 'completed' ? 'active' : ''}">Completed</button>
          </div>
          <div class="mytasks-search"><span>🔍</span><input data-search placeholder="Search tasks..." value="${escape(query)}"></div>
          <table class="mytasks-table">
            <thead><tr><th></th><th>Task</th><th>Due</th><th>Priority</th><th>Status</th></tr></thead>
            <tbody>
            ${list.map((t) => `
              <tr data-select="${escape(String((t as any).id || ''))}" class="${String((t as any).id) === selectedId ? 'selected' : ''}">
                <td><input type="checkbox" ${isDone(t) ? 'checked' : ''} data-check="${escape(String((t as any).id || ''))}"></td>
                <td><strong>${escape(t.title || '')}</strong></td>
                <td>${escape(fmtDue(t))}</td>
                <td><span class="pill pill-${(t.priority || 'Medium').toLowerCase()}">${escape(t.priority || 'Medium')}</span></td>
                <td><span class="pill pill-blue">${isDone(t) ? 'Completed' : 'Open'}</span></td>
              </tr>`).join('') || `<tr><td colspan="5">No tasks found.</td></tr>`}
            </tbody>
          </table>
        </section>

        <aside class="employee-card mytasks-right">
          ${sel ? `
            <p class="ws-muted">Task</p>
            <h2>${escape(sel.title || '')}</h2>
            <p class="detail-line"><span>👤</span><span>Assigned lead<br><strong>${escape(sel.lead_name || sel.leadName || '—')}</strong></span></p>
            <p class="detail-line"><span>📅</span><span>Due<br><strong>${escape(fmtDue(sel))}</strong></span></p>
            <p class="detail-line"><span>🚩</span><span>Priority<br><span class="pill pill-${(sel.priority || 'Medium').toLowerCase()}">${escape(sel.priority || 'Medium')}</span></span></p>
            <hr>
            <p class="ws-muted">Notes</p>
            <p>${escape(sel.notes || sel.description || 'No notes.')}</p>
            <div class="detail-actions">
              <button class="btn-primary" data-complete="${escape(String((sel as any).id || ''))}">✓ Mark complete</button>
              <button class="btn-outline" data-open-lead="${escape(sel.lead_name || sel.leadName || '')}">↗ Open lead</button>
            </div>
          ` : `<p>No task selected.</p>`}
        </aside>
      </div>`;

      // Tabs
      box.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = (b as HTMLElement).dataset.tab as any; render(); }));
      // Search
      box.querySelector('[data-search]')?.addEventListener('input', (e) => { query = (e.target as HTMLInputElement).value; render(); });
      // Row select
      box.querySelectorAll('[data-select]').forEach((r) => r.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).tagName === 'INPUT') return;
        selectedId = (r as HTMLElement).dataset.select || ''; render();
      }));
      // Checkbox = Mark complete / reopen
      box.querySelectorAll('[data-check]').forEach((c) => c.addEventListener('change', async (e) => {
        e.stopPropagation();
        const id = (c as HTMLElement).dataset.check || '';
        const checked = (c as HTMLInputElement).checked;
        await request(`/mine/tasks/${id}`, { status: checked ? 'Completed' : 'To Do' }, 'PATCH');
        onSaved();
      }));
      // Mark complete button
      box.querySelector('[data-complete]')?.addEventListener('click', async (e) => {
        const id = (e.currentTarget as HTMLElement).dataset.complete || '';
        await request(`/mine/tasks/${id}`, { status: 'Completed' }, 'PATCH');
        onSaved();
      });
      // Open lead button
      box.querySelector('[data-open-lead]')?.addEventListener('click', () => {
        // Left se My Leads kholne ka event — workspace.ts me handle hai
        box.closest('.employee-workspace')?.querySelector<HTMLButtonElement>('[data-ws-nav="leads"]')?.click();
      });
    };

    render();
  } catch (e) {
    box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`;
  }
}