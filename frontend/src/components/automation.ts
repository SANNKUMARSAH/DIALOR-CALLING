import {
  getData,
  addItem,
  updateItem,
  deleteItem,
  generateId
} from '../services/storage';

interface Automation {
  id: string;
  name: string;
  description: string;
  trigger: string;
  action: string;
  disposition: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
}

const STORAGE_KEY = 'automations';

const triggers = [
  'New Lead',
  'New Customer',
  'Follow-up Due',
  'Task Due',
  'New Sale',
  'Call Ended',
  'Call Disposition Updated'
];

const actions = [
  'Create Task',
  'Send Reminder',
  'Assign Lead',
  'Update Status',
  'Create Follow-up',
  'Set Call Disposition',
  'Create Follow-up from Disposition'
];

const dispositions = [
  'Interested',
  'Not Interested',
  'Callback',
  'Busy',
  'No Answer',
  'Wrong Number',
  'DND',
  'Follow-up',
  'Converted',
  'Voicemail'
];

export function renderAutomation(): void {
  const content = document.getElementById('content');
  if (!content) return;

  let searchText = '';
  let statusFilter = 'All';
  let dispositionFilter = 'All';

  function getAutomations(): Automation[] {
    return getData<Automation>(STORAGE_KEY);
  }

  function renderPage(): void {
    const automations = getAutomations();

    const filtered = automations.filter(item => {
      const matchesSearch =
        item.name.toLowerCase().includes(searchText.toLowerCase()) ||
        item.description.toLowerCase().includes(searchText.toLowerCase());

      const matchesStatus =
        statusFilter === 'All' || item.status === statusFilter;

      const matchesDisposition =
        dispositionFilter === 'All' || (item.disposition || '') === dispositionFilter;

      return matchesSearch && matchesStatus && matchesDisposition;
    });

    const activeCount = automations.filter(a => a.status === 'Active').length;
    const inactiveCount = automations.filter(a => a.status === 'Inactive').length;

    content!.innerHTML = `
      <div class="module-page">
        <div class="module-header">
          <div>
            <h2>Automation</h2>
            <p>Manage your business workflows, call disposition and automated actions.</p>
          </div>
          <button class="primary-btn" id="addAutomationBtn">
            + Create Automation
          </button>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <h3>Total Automations</h3>
            <h2>${automations.length}</h2>
          </div>
          <div class="stat-card">
            <h3>Active</h3>
            <h2>${activeCount}</h2>
          </div>
          <div class="stat-card">
            <h3>Inactive</h3>
            <h2>${inactiveCount}</h2>
          </div>
        </div>

        <div class="module-toolbar">
          <input
            type="text"
            id="automationSearch"
            placeholder="Search automations..."
            value="${escapeHTML(searchText)}"
          />

          <select id="statusFilter">
            <option value="All" ${statusFilter === 'All' ? 'selected' : ''}>All Status</option>
            <option value="Active" ${statusFilter === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Inactive" ${statusFilter === 'Inactive' ? 'selected' : ''}>Inactive</option>
          </select>

          <select id="dispositionFilter">
            <option value="All" ${dispositionFilter === 'All' ? 'selected' : ''}>All Dispositions</option>
            ${dispositions.map(d => `
              <option value="${d}" ${dispositionFilter === d ? 'selected' : ''}>${d}</option>
            `).join('')}
          </select>
        </div>

        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>Automation Name</th>
                <th>Trigger</th>
                <th>Action</th>
                <th>Call Disposition</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length
                  ? filtered.map(item => `
                    <tr>
                      <td>
                        <strong>${escapeHTML(item.name)}</strong>
                        <br>
                        <small>${escapeHTML(item.description)}</small>
                      </td>
                      <td>${escapeHTML(item.trigger)}</td>
                      <td>${escapeHTML(item.action)}</td>
                      <td>
                        <span class="status-badge">
                          ${escapeHTML(item.disposition || '—')}
                        </span>
                      </td>
                      <td>
                        <span class="status-badge ${item.status === 'Active' ? 'success' : 'inactive'}">
                          ${item.status}
                        </span>
                      </td>
                      <td>${new Date(item.createdAt).toLocaleDateString()}</td>
                      <td>
                        <button class="action-btn" data-edit="${item.id}">Edit</button>
                        <button class="action-btn" data-toggle="${item.id}">
                          ${item.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                        <button class="action-btn danger" data-delete="${item.id}">Delete</button>
                      </td>
                    </tr>
                  `).join('')
                  : `<tr><td colspan="7" style="text-align:center;padding:25px;">No automations found.</td></tr>`
              }
            </tbody>
          </table>
        </div>

        <div id="automationFormContainer"></div>
      </div>
    `;

    attachEvents();
  }

  function escapeHTML(value: string): string {
    return value.replace(/[&<>"']/g, char => {
      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      };
      return entities[char];
    });
  }

  function showForm(item?: Automation): void {
    const formContainer = document.getElementById('automationFormContainer');
    if (!formContainer) return;

    const isEdit = Boolean(item);

    formContainer.innerHTML = `
      <div class="form-card">
        <h3>${isEdit ? 'Edit Automation' : 'Create Automation'}</h3>

        <form id="automationForm">
          <div class="form-group">
            <label>Automation Name *</label>
            <input
              type="text"
              id="automationName"
              required
              maxlength="80"
              value="${escapeHTML(item?.name || '')}"
              placeholder="e.g. Lead Follow-up Reminder"
            />
          </div>

          <div class="form-group">
            <label>Description</label>
            <textarea
              id="automationDescription"
              rows="3"
              maxlength="300"
              placeholder="Describe what this automation is for..."
            >${escapeHTML(item?.description || '')}</textarea>
          </div>

          <div class="form-group">
            <label>Trigger *</label>
            <select id="automationTrigger" required>
              <option value="">Select Trigger</option>
              ${triggers.map(trigger => `
                <option value="${trigger}" ${item?.trigger === trigger ? 'selected' : ''}>
                  ${trigger}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Action *</label>
            <select id="automationAction" required>
              <option value="">Select Action</option>
              ${actions.map(action => `
                <option value="${action}" ${item?.action === action ? 'selected' : ''}>
                  ${action}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Call Disposition *</label>
            <select id="automationDisposition" required>
              <option value="">Select Call Disposition</option>
              ${dispositions.map(d => `
                <option value="${d}" ${(item?.disposition || '') === d ? 'selected' : ''}>
                  ${d}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Status</label>
            <select id="automationStatus">
              <option value="Active" ${item?.status !== 'Inactive' ? 'selected' : ''}>Active</option>
              <option value="Inactive" ${item?.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </div>

          <div class="form-actions">
            <button type="submit" class="primary-btn">
              ${isEdit ? 'Update Automation' : 'Save Automation'}
            </button>
            <button type="button" class="secondary-btn" id="cancelAutomationBtn">
              Cancel
            </button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('cancelAutomationBtn')?.addEventListener('click', () => {
      formContainer.innerHTML = '';
    });

    document.getElementById('automationForm')?.addEventListener('submit', event => {
      event.preventDefault();

      const name = (document.getElementById('automationName') as HTMLInputElement).value.trim();
      const description = (document.getElementById('automationDescription') as HTMLTextAreaElement).value.trim();
      const trigger = (document.getElementById('automationTrigger') as HTMLSelectElement).value;
      const action = (document.getElementById('automationAction') as HTMLSelectElement).value;
      const disposition = (document.getElementById('automationDisposition') as HTMLSelectElement).value;
      const status = (document.getElementById('automationStatus') as HTMLSelectElement).value as 'Active' | 'Inactive';

      if (!name || !trigger || !action || !disposition) {
        alert('Please fill all required fields.');
        return;
      }

      if (item) {
        updateItem<Automation>(STORAGE_KEY, {
          ...item,
          name,
          description,
          trigger,
          action,
          disposition,
          status
        });
      } else {
        addItem<Automation>(STORAGE_KEY, {
          id: generateId(),
          name,
          description,
          trigger,
          action,
          disposition,
          status,
          createdAt: new Date().toISOString()
        });
      }

      renderPage();
    });
  }

  function attachEvents(): void {
    document.getElementById('addAutomationBtn')?.addEventListener('click', () => {
      showForm();
    });

    document.getElementById('automationSearch')?.addEventListener('input', event => {
      searchText = (event.target as HTMLInputElement).value;
      renderPage();
      const searchInput = document.getElementById('automationSearch') as HTMLInputElement;
      searchInput.focus();
      searchInput.setSelectionRange(searchText.length, searchText.length);
    });

    document.getElementById('statusFilter')?.addEventListener('change', event => {
      statusFilter = (event.target as HTMLSelectElement).value;
      renderPage();
    });

    document.getElementById('dispositionFilter')?.addEventListener('change', event => {
      dispositionFilter = (event.target as HTMLSelectElement).value;
      renderPage();
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach(button => {
      button.addEventListener('click', () => {
        const item = getAutomations().find(a => a.id === button.dataset.edit);
        if (item) showForm(item);
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-delete]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.delete;
        if (!id) return;
        if (confirm('Are you sure you want to delete this automation?')) {
          deleteItem<Automation>(STORAGE_KEY, id);
          renderPage();
        }
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach(button => {
      button.addEventListener('click', () => {
        const item = getAutomations().find(a => a.id === button.dataset.toggle);
        if (!item) return;
        updateItem<Automation>(STORAGE_KEY, {
          ...item,
          status: item.status === 'Active' ? 'Inactive' : 'Active'
        });
        renderPage();
      });
    });
  }

  renderPage();
}