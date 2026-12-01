import { request, escape, options, bindForms, type Task } from './api';

export async function renderMyTasks(box: HTMLElement, onSaved: () => void) {
  box.innerHTML = '<p role="status" data-work-status>Loading tasks…</p>';
  try {
    const tasks = await request<Task[]>('/mine/tasks');
    box.innerHTML = `
      <p role="status" data-work-status></p>
      <section class="employee-card"><h2>My Tasks</h2>
      ${tasks.map(t => `
        <form class="card" data-path="/mine/tasks/${escape(t.id)}" data-method="PATCH">
          <h3>${escape(t.title)}</h3><p>${escape(t.description)}</p><p>Due ${escape(t.due_date || '—')}</p>
          <label>Status <select name="status">${options(['To Do', 'In Progress', 'Review', 'Completed'], t.status === 'Pending' ? 'To Do' : t.status)}</select></label>
          <button type="submit" class="btn-primary">Save Task</button>
        </form>`).join('') || '<p>No assigned tasks.</p>'}
      </section>`;
    bindForms(box, onSaved);
  } catch (e) { box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`; }
}