import { getData, deleteItem } from '../services/storage';
import { moduleRequest, syncRows, storeRow, saveModuleRow, deleteModuleRow, rowText } from '../services/moduleApi';

interface Task {
  id: string;
  title: string;
  description: string;
  projectId: string;
  assignedTo: string;
  priority: 'Low' | 'Medium' | 'High';
  status: 'To Do' | 'In Progress' | 'Review' | 'Completed';
  dueDate: string;
  createdAt: string;
}

const STORAGE_KEY = 'tasks';

function fromRow(row: Record<string, unknown>): Task {
  return {
    id: rowText(row, 'id'),
    title: rowText(row, 'title'),
    description: rowText(row, 'description'),
    projectId: rowText(row, 'project_id'),
    assignedTo: rowText(row, 'assigned_to'),
    priority: (rowText(row, 'priority') || 'Medium') as Task['priority'],
    status: (rowText(row, 'status') === 'Pending' ? 'To Do' : rowText(row, 'status') || 'To Do') as Task['status'],
    dueDate: rowText(row, 'due_date'),
    createdAt: rowText(row, 'created_at')
  };
}

function projectName(id: string): string {
  return getData<{ id: string; name: string }>('dialor.taskProjects').find(project => project.id === id)?.name || id;
}

function escapeHTML(value: string): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char] || char);
}

function renderTaskList(search = '', status = ''): string {
  const tasks = getData<Task>(STORAGE_KEY);
  const filtered = tasks.filter(task => {
    const matchesSearch = [task.title, task.description, task.projectId, task.assignedTo]
      .some(value => (value || '').toLowerCase().includes(search.toLowerCase()));
    return matchesSearch && (!status || task.status === status);
  });

  const rows = filtered.map(task => `
    <tr data-id="${escapeHTML(task.id)}">
      <td>${escapeHTML(task.title)}</td>
      <td>${escapeHTML(projectName(task.projectId) || '-')}</td>
      <td>${escapeHTML(task.assignedTo || '-')}</td>
      <td>${escapeHTML(task.priority)}</td>
      <td>${escapeHTML(task.status)}</td>
      <td>${escapeHTML(task.dueDate || '-')}</td>
      <td>
        <button type="button" class="btn-primary btn-sm" data-action="edit" data-id="${escapeHTML(task.id)}">Edit</button>
        <button type="button" class="btn-primary btn-sm" data-action="delete" data-id="${escapeHTML(task.id)}">Delete</button>
      </td>
    </tr>
  `).join('');

  return `
    <div class="toolbar">
      <input id="task-search" class="search" placeholder="Search tasks..." value="${escapeHTML(search)}"/>
      <select id="task-filter">
        <option value="">All Status</option>
        ${['To Do', 'In Progress', 'Review', 'Completed'].map(s =>
          `<option value="${s}" ${status === s ? 'selected' : ''}>${s}</option>`
        ).join('')}
      </select>
      <button type="button" class="btn-primary" id="add-task">+ Add New Task</button>
    </div>
    <p>Total Tasks: <strong>${filtered.length}</strong></p>
    <table class="table">
      <thead><tr><th>Task</th><th>Project ID</th><th>Assigned To</th><th>Priority</th><th>Status</th><th>Due Date</th><th>Actions</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7">No tasks found.</td></tr>'}</tbody>
    </table>
  `;
}

function renderTaskForm(task?: Task): string {
  return `
    <h2>${task ? 'Edit Task' : 'Create New Task'}</h2>
    <form id="task-form" method="post" action="javascript:void(0)">
      ${task ? `<input type="hidden" name="id" value="${escapeHTML(task.id)}"/>` : ''}
      <label>Task Title:
        <input name="title" required value="${escapeHTML(task?.title || '')}"/>
      </label><br/>
      <label>Description:
        <textarea name="description">${escapeHTML(task?.description || '')}</textarea>
      </label><br/>
      <label>Project ID:
        <select name="projectId">
          <option value="">No project</option>
          ${getData<{ id: string; name: string }>('dialor.taskProjects').map(project =>
            `<option value="${escapeHTML(project.id)}" ${task?.projectId === project.id ? 'selected' : ''}>${escapeHTML(project.name)}</option>`
          ).join('')}
          ${task?.projectId && projectName(task.projectId) === task.projectId
            ? `<option value="${escapeHTML(task.projectId)}" selected>${escapeHTML(task.projectId)} (existing)</option>` : ''}
        </select>
      </label><br/>
      <label>Assigned To:
        <input name="assignedTo" value="${escapeHTML(task?.assignedTo || '')}"/>
      </label><br/>
      <label>Priority:
        <select name="priority">
          ${['Low', 'Medium', 'High'].map(p =>
            `<option value="${p}" ${task?.priority === p ? 'selected' : ''}>${p}</option>`
          ).join('')}
        </select>
      </label><br/>
      <label>Status:
        <select name="status">
          ${['To Do', 'In Progress', 'Review', 'Completed'].map(s =>
            `<option value="${s}" ${task?.status === s ? 'selected' : ''}>${s}</option>`
          ).join('')}
        </select>
      </label><br/>
      <label>Due Date:
        <input type="date" name="dueDate" value="${escapeHTML(task?.dueDate || '')}"/>
      </label><br/>
      <button type="button" class="btn-primary" id="save-task">Save Task</button>
      <button type="button" class="btn-primary" id="cancel-task">Cancel</button>
    </form>
  `;
}

export function renderTask(): void {
  const content = document.getElementById('content');
  if (!content) return;

  if (window.location.search.includes('title=')) {
    window.history.replaceState({}, '', window.location.pathname);
  }

  // FIX: renderTask dobara call hone pe listener double na lage
  if ((content as HTMLElement & { dataset: DOMStringMap }).dataset.taskBound === '1') {
    content.innerHTML = `<h2>Task Management</h2>${renderTaskList('', '')}`;
    return;
  }
  (content as HTMLElement & { dataset: DOMStringMap }).dataset.taskBound = '1';

  let search = '';
  let status = '';
  let saving = false;

  function showList(): void {
    content!.innerHTML = `<h2>Task Management</h2>${renderTaskList(search, status)}`;
  }

  async function doSave(form: HTMLFormElement): Promise<void> {
    if (saving) return;
    const formData = new FormData(form);
    const id = String(formData.get('id') || '').trim();
    const existing = id ? getData<Task>(STORAGE_KEY).find(item => item.id === id) : undefined;
    const title = String(formData.get('title') || '').trim();
    if (!title) { alert('Task title is required.'); return; }
    if (id && !existing) { alert('Task not found.'); return; }

    const newTask: Task = {
      id: id || '',
      title,
      description: String(formData.get('description') || '').trim(),
      projectId: String(formData.get('projectId') || '').trim(),
      assignedTo: String(formData.get('assignedTo') || '').trim(),
      priority: formData.get('priority') as Task['priority'],
      status: formData.get('status') as Task['status'],
      dueDate: String(formData.get('dueDate') || ''),
      createdAt: existing?.createdAt || new Date().toISOString()
    };

    saving = true;
    try {
      const row = await saveModuleRow(STORAGE_KEY, id || '', {
        title: newTask.title,
        description: newTask.description,
        project_id: newTask.projectId,
        assigned_to: newTask.assignedTo,
        priority: newTask.priority,
        status: newTask.status,
        due_date: newTask.dueDate,
      });
      const saved: Task = row && rowText(row, 'id') ? fromRow(row as Record<string, unknown>) : { ...newTask };
      if (!saved.id) saved.id = id || `task-${Date.now()}`;
      storeRow(STORAGE_KEY, saved, saved.id);
    } catch (error) {
      console.warn('Task save to server failed, saving locally:', error);
      if (!newTask.id) newTask.id = `task-${Date.now()}`;
      storeRow(STORAGE_KEY, newTask, newTask.id);
    } finally {
      saving = false;
    }
    showList();
  }

  content.addEventListener('click', async (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const button = target.closest('button') as HTMLButtonElement | null;
    if (!button) return;

    // FIX: Save button pe preventDefault MAT lagao, warna click hi block ho jayega
    if (button.id === 'save-task') {
      const form = content!.querySelector('#task-form') as HTMLFormElement | null;
      if (form) await doSave(form);
      return;
    }

    if (button.id === 'add-task') {
      content!.innerHTML = renderTaskForm();
      return;
    }
    if (button.id === 'cancel-task') {
      showList();
      return;
    }
    if (button.type === 'submit') return;

    const action = button.dataset.action;
    const id = button.dataset.id || button.closest('tr')?.getAttribute('data-id');
    if (!action || !id) return;

    const task = getData<Task>(STORAGE_KEY).find(item => item.id === id);
    if (!task) { alert('Task not found.'); return; }

    if (action === 'edit') {
      content!.innerHTML = renderTaskForm(task);
      return;
    }

    if (action === 'delete' && confirm(`Delete task "${task.title}"?`)) {
      try { await deleteModuleRow(STORAGE_KEY, id); }
      catch (e) { console.warn('Server delete failed, deleting locally:', e); }
      deleteItem<Task>(STORAGE_KEY, id);
      showList();
    }
  });

  content.addEventListener('input', (event: Event) => {
    const target = event.target as HTMLInputElement;
    if (target.id !== 'task-search') return;
    search = target.value;
    const cursor = target.selectionStart;
    showList();
    const input = content!.querySelector('#task-search') as HTMLInputElement;
    if (input) { input.focus(); input.setSelectionRange(cursor, cursor); }
  });

  content.addEventListener('change', (event: Event) => {
    const target = event.target as HTMLSelectElement;
    if (target.id === 'task-filter') {
      status = target.value;
      showList();
    }
  });

  // Backup: agar form submit se save ho to bhi doSave chale
  content.addEventListener('submit', async (event: SubmitEvent) => {
    const form = event.target as HTMLFormElement;
    if (form.id !== 'task-form') return;
    event.preventDefault();
    await doSave(form);
  });

  content.innerHTML = '<p>Loading records...</p>';
  const loadingView = content.firstElementChild;
  void (async () => {
    try {
      const rows = await moduleRequest<Record<string, unknown>[]>(STORAGE_KEY);
      syncRows(STORAGE_KEY, rows.map(fromRow));
      syncRows('dialor.taskProjects', await moduleRequest<{ id: string; name: string }[]>('projects'), () => false);
    } catch (error) {
      if (loadingView?.isConnected) alert(error instanceof Error ? error.message : 'List could not load.');
    } finally {
      if (loadingView?.isConnected) showList();
    }
  })();
}