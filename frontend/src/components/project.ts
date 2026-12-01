import {
  deleteModuleRow,
  moduleRequest,
  rowText,
  saveModuleRow,
} from '../services/moduleApi';

type DatabaseRow = Record<string, unknown>;

interface Project {
  id: string;
  name: string;
  customerId: string;
  clientName: string;
  description: string;
  budget: number | null;
  startDate: string;
  deadline: string;
  status: string;
  priority: string;
}

interface ProjectCustomer {
  id: string;
  name: string;
}

const projectStatuses = ['Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled'];
const projectPriorities = ['Low', 'Medium', 'High'];

const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => htmlEntities[character]);
}

function readProject(row: DatabaseRow): Project {
  return {
    id: rowText(row, 'id'),
    name: rowText(row, 'name'),
    customerId: rowText(row, 'customer_id'),
    clientName: rowText(row, 'client_name'),
    description: rowText(row, 'description'),
    budget: row.budget == null ? null : Number(row.budget),
    startDate: rowText(row, 'start_date').slice(0, 10),
    deadline: rowText(row, 'end_date').slice(0, 10),
    status: rowText(row, 'status'),
    priority: rowText(row, 'priority'),
  };
}

function renderOptions(values: string[], selected: string): string {
  const choices = [...new Set([...values, selected].filter(Boolean))];

  return choices.map(value => `
    <option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>
      ${escapeHtml(value)}
    </option>
  `).join('');
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

const budgetFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});

export function renderProject(): void {
  const content = document.getElementById('content');
  if (!content) return;

  const page = document.createElement('section');
  page.innerHTML = '<h2>Project Management</h2><p role="status">Loading projects…</p>';
  content.replaceChildren(page);

  let projects: Project[] = [];
  let customers: ProjectCustomer[] = [];
  let searchTerm = '';
  let statusFilter = '';

  function showList(message = ''): void {
    if (!page.isConnected) return;

    page.innerHTML = `
      <h2>Project Management</h2>

      <div class="filters">
        <input type="search" data-project-search aria-label="Search projects"
          placeholder="Search projects…" value="${escapeHtml(searchTerm)}">

        <select data-project-status aria-label="Filter by project status">
          <option value="">All Status</option>
          ${renderOptions(
            [...projectStatuses, ...projects.map(project => project.status)],
            statusFilter,
          )}
        </select>

        <button type="button" class="btn-primary" data-project-create>
          + Create Project
        </button>
      </div>

      <p role="status" data-project-message>${escapeHtml(message)}</p>
      <p data-project-count></p>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Project ID</th>
              <th>Project Name</th>
              <th>Client</th>
              <th>Budget</th>
              <th>Deadline</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody data-project-rows></tbody>
        </table>
      </div>
    `;

    const search = page.querySelector<HTMLInputElement>('[data-project-search]')!;
    const status = page.querySelector<HTMLSelectElement>('[data-project-status]')!;
    const rows = page.querySelector<HTMLTableSectionElement>('[data-project-rows]')!;
    const count = page.querySelector<HTMLElement>('[data-project-count]')!;
    const feedback = page.querySelector<HTMLElement>('[data-project-message]')!;

    function showRows(): void {
      const query = searchTerm.trim().toLowerCase();
      const visible = projects.filter(project => {
        const matchesSearch = [project.id, project.name, project.clientName]
          .some(value => value.toLowerCase().includes(query));

        return matchesSearch && (!statusFilter || project.status === statusFilter);
      });

      count.textContent = `Showing ${visible.length} of ${projects.length} projects`;

      rows.innerHTML = visible.map(project => `
        <tr>
          <td>${escapeHtml(project.id)}</td>
          <td>${escapeHtml(project.name)}</td>
          <td>${escapeHtml(project.clientName || '—')}</td>
          <td>${project.budget == null ? '—' : budgetFormatter.format(project.budget)}</td>
          <td>${escapeHtml(project.deadline || '—')}</td>
          <td>${escapeHtml(project.status || '—')}</td>
          <td>${escapeHtml(project.priority || '—')}</td>
          <td>
            <button type="button" data-action="view" data-id="${escapeHtml(project.id)}">View</button>
            <button type="button" data-action="edit" data-id="${escapeHtml(project.id)}">Edit</button>
            <button type="button" data-action="delete" data-id="${escapeHtml(project.id)}">Delete</button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="8">No projects found.</td></tr>';
    }

    search.addEventListener('input', () => {
      searchTerm = search.value;
      showRows();
    });

    status.addEventListener('change', () => {
      statusFilter = status.value;
      showRows();
    });

    page.querySelector('[data-project-create]')!
      .addEventListener('click', () => showForm());

    rows.addEventListener('click', async event => {
      if (!(event.target instanceof HTMLElement)) return;
      const button = event.target.closest<HTMLButtonElement>('button[data-action]');
      if (!button || button.disabled) return;

      const project = projects.find(item => item.id === button.dataset.id);
      if (!project) return;

      if (button.dataset.action === 'view') {
        showDetails(project);
      } else if (button.dataset.action === 'edit') {
        showForm(project);
      } else if (button.dataset.action === 'delete') {
        if (!window.confirm(`Delete "${project.name}"?`)) return;

        button.disabled = true;
        try {
          await deleteModuleRow('projects', project.id);
          projects = projects.filter(item => item.id !== project.id);
          if (rows.isConnected) showRows();
          feedback.textContent = 'Project deleted.';
        } catch (error) {
          feedback.textContent = errorMessage(error);
        } finally {
          button.disabled = false;
        }
      }
    });

    showRows();
  }

  function showDetails(project: Project): void {
    page.innerHTML = `
      <h2>${escapeHtml(project.name)}</h2>
      <dl>
        <dt>Client</dt><dd>${escapeHtml(project.clientName || '—')}</dd>
        <dt>Description</dt><dd>${escapeHtml(project.description || '—')}</dd>
        <dt>Budget</dt><dd>${project.budget == null ? '—' : budgetFormatter.format(project.budget)}</dd>
        <dt>Start Date</dt><dd>${escapeHtml(project.startDate || '—')}</dd>
        <dt>Deadline</dt><dd>${escapeHtml(project.deadline || '—')}</dd>
        <dt>Status</dt><dd>${escapeHtml(project.status || '—')}</dd>
        <dt>Priority</dt><dd>${escapeHtml(project.priority || '—')}</dd>
      </dl>
      <button type="button" data-back>Back</button>
      <button type="button" class="btn-primary" data-edit>Edit Project</button>
    `;

    page.querySelector('[data-back]')!.addEventListener('click', () => showList());
    page.querySelector('[data-edit]')!.addEventListener('click', () => showForm(project));
  }

  function showForm(project?: Project): void {
    const customerOptions = [...customers];
    if (project?.customerId && !customerOptions.some(item => item.id === project.customerId)) {
      customerOptions.push({
        id: project.customerId,
        name: project.clientName || 'Current customer',
      });
    }

    page.innerHTML = `
      <h2>${project ? 'Edit Project' : 'Create New Project'}</h2>

      <form id="project-form">
        <label>Project Name
          <input name="name" value="${escapeHtml(project?.name ?? '')}" required>
        </label>

        <label>Customer
          <select name="customerId">
            <option value="">Select customer</option>
            ${customerOptions.map(customer => `
              <option value="${escapeHtml(customer.id)}"
                ${customer.id === project?.customerId ? 'selected' : ''}>
                ${escapeHtml(customer.name)}
              </option>
            `).join('')}
          </select>
        </label>

        <label>Client Name
          <input name="clientName" value="${escapeHtml(project?.clientName ?? '')}">
        </label>

        <label>Description
          <textarea name="description">${escapeHtml(project?.description ?? '')}</textarea>
        </label>

        <label>Budget
          <input name="budget" type="number" min="0" step="0.01"
            value="${escapeHtml(String(project?.budget ?? ''))}">
        </label>

        <label>Start Date
          <input name="startDate" type="date" value="${escapeHtml(project?.startDate ?? '')}">
        </label>

        <label>Deadline
          <input name="deadline" type="date" value="${escapeHtml(project?.deadline ?? '')}">
        </label>

        <label>Status
          <select name="status">${renderOptions(projectStatuses, project?.status || 'Planning')}</select>
        </label>

        <label>Priority
          <select name="priority">${renderOptions(projectPriorities, project?.priority || 'Medium')}</select>
        </label>

        <p role="status" data-form-message></p>

        <button type="submit" class="btn-primary">
          ${project ? 'Save Changes' : 'Create Project'}
        </button>
        <button type="button" data-cancel>Cancel</button>
      </form>
    `;

    const form = page.querySelector<HTMLFormElement>('#project-form')!;
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const cancel = form.querySelector<HTMLButtonElement>('[data-cancel]')!;
    const feedback = form.querySelector<HTMLElement>('[data-form-message]')!;
    const customerSelect = form.querySelector<HTMLSelectElement>('[name="customerId"]')!;
    const clientNameInput = form.querySelector<HTMLInputElement>('[name="clientName"]')!;

    customerSelect.addEventListener('change', () => {
      const customer = customerOptions.find(item => item.id === customerSelect.value);
      if (customer) clientNameInput.value = customer.name;
    });

    cancel.addEventListener('click', () => showList());

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;

      const data = new FormData(form);
      const field = (name: string) => String(data.get(name) ?? '').trim();

      const name = field('name');
      const startDate = field('startDate');
      const deadline = field('deadline');
      const budget = field('budget');

      if (!name) {
        feedback.textContent = 'Enter a project name.';
        return;
      }

      if (startDate && deadline && deadline < startDate) {
        feedback.textContent = 'Deadline must be on or after the start date.';
        return;
      }

      submit.disabled = true;
      cancel.disabled = true;
      feedback.textContent = 'Saving project…';

      try {
        const savedRow = await saveModuleRow('projects', project?.id ?? '', {
          name,
          customer_id: field('customerId') || null,
          client_name: field('clientName') || null,
          description: field('description') || null,
          budget: budget === '' ? null : Number(budget),
          start_date: startDate || null,
          end_date: deadline || null,
          status: field('status'),
          priority: field('priority'),
        });

        const saved = readProject(savedRow);
        if (project) {
          projects = projects.map(item => item.id === saved.id ? saved : item);
        } else {
          projects = [saved, ...projects];
        }

        if (form.isConnected) {
          showList(project ? 'Project updated.' : 'Project created.');
        }
      } catch (error) {
        feedback.textContent = errorMessage(error);
      } finally {
        submit.disabled = false;
        cancel.disabled = false;
      }
    });
  }

  void Promise.allSettled([
    moduleRequest<DatabaseRow[]>('projects'),
    moduleRequest<ProjectCustomer[]>('customers'),
  ]).then(([projectResult, customerResult]) => {
    if (!page.isConnected) return;

    if (projectResult.status === 'rejected') {
      page.querySelector<HTMLElement>('[role="status"]')!.textContent =
        `Could not load projects. ${errorMessage(projectResult.reason)}`;
      return;
    }

    projects = projectResult.value.map(readProject);

    if (customerResult.status === 'fulfilled') {
      customers = customerResult.value;
    }

    showList(customerResult.status === 'rejected'
      ? 'Projects loaded. The customer list could not be loaded.'
      : '');
  });
}