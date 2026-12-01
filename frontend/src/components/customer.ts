import { openAddCustomerModal } from './customerForm';
import { fetchCustomers } from './leads';

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  address: string | null;
  created_at: string | null;
  status?: string | null;
};

function escapeHtml(value: string | null | undefined): string {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  return (value ?? '').replace(/[&<>"']/g, char => entities[char]);
}

function formatDate(value: string | null): string {
  if (!value) return '-';

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('en-IN');
}

function getStatusPill(status: string): string {
  const className = status === 'Active'
    ? 'pill-connected'
    : status === 'Lead'
      ? 'pill-lead'
      : 'pill-inactive';

  return `<span class="pill ${className}">${escapeHtml(status)}</span>`;
}

async function readResponse(response: Response | undefined) {
  if (!response) throw new Error('Customer access ke liye sign in karo.');

  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Customer API returned HTTP ${response.status}.`);
  }

  return result;
}

export function renderCustomer(): void {
  const content = document.getElementById('content');
  if (!content) return;

  let customers: Customer[] = [];
  let busy = false;

  content.innerHTML = `
    <div class="dash-head">
      <h2>Customer Management</h2>
      <p class="muted">Manage and view all customers in your account</p>
    </div>

    <div class="customer-toolbar">
      <input id="searchInput" placeholder="Filter by name, company, email..." />
      <select id="statusFilter">
        <option>All</option>
        <option>Active</option>
        <option>Lead</option>
        <option>Inactive</option>
      </select>
      <button class="save-btn" id="addCustomerBtn">+ Add New Customer</button>
      <button class="icon-btn" id="reloadCustomers">Reload customers</button>
    </div>

    <p id="customerMessage" class="muted" role="status"></p>

    <div class="table-card">
      <table class="table">
        <thead>
          <tr>
            <th>ID</th><th>Name</th><th>Phone</th><th>Email</th>
            <th>Company</th><th>Address</th><th>Status</th>
            <th>Created</th><th>Actions</th>
          </tr>
        </thead>
        <tbody id="customerTbody"></tbody>
      </table>
      <p id="customerCount" class="muted" style="margin-top:12px"></p>
    </div>
  `;

  const search = content.querySelector<HTMLInputElement>('#searchInput')!;
  const statusFilter = content.querySelector<HTMLSelectElement>('#statusFilter')!;
  const tbody = content.querySelector<HTMLTableSectionElement>('#customerTbody')!;
  const count = content.querySelector<HTMLElement>('#customerCount')!;
  const message = content.querySelector<HTMLElement>('#customerMessage')!;
  const addButton = content.querySelector<HTMLButtonElement>('#addCustomerBtn')!;
  const reloadButton = content.querySelector<HTMLButtonElement>('#reloadCustomers')!;

  function renderTable(): void {
    const query = search.value.trim().toLowerCase();

    const list = customers.filter(customer => {
      const text = [customer.name, customer.phone, customer.email, customer.company]
        .join(' ')
        .toLowerCase();
      const status = customer.status ?? 'Active';

      return text.includes(query) &&
        (statusFilter.value === 'All' || status === statusFilter.value);
    });

    count.textContent = `Showing ${list.length} of ${customers.length} customers`;

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9">Koi customer nahi mila.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(customer => {
      const id = escapeHtml(customer.id);
      const initials = customer.name.trim().split(/\s+/).slice(0, 2)
        .map(part => part.charAt(0)).join('').toUpperCase();

      return `
        <tr>
          <td>${id}</td>
          <td>
            <div class="call-name">
              <span class="call-avatar">${escapeHtml(initials)}</span>
              <b>${escapeHtml(customer.name)}</b>
            </div>
          </td>
          <td>${escapeHtml(customer.phone || '-')}</td>
          <td>${escapeHtml(customer.email || '-')}</td>
          <td>${escapeHtml(customer.company || '-')}</td>
          <td>${escapeHtml(customer.address || '-')}</td>
          <td>${getStatusPill(customer.status ?? 'Active')}</td>
          <td>${formatDate(customer.created_at)}</td>
          <td>
            <button class="icon-btn" data-view="${id}" aria-label="View customer">👁️</button>
            <button class="icon-btn" data-del="${id}" aria-label="Delete customer">🗑️</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  async function loadCustomers(): Promise<void> {
    const result = await readResponse(await fetchCustomers());

    if (!Array.isArray(result.data)) {
      throw new Error('Customer API se list nahi mili.');
    }

    customers = result.data;
  }

  async function runAction(
    progress: string,
    failure: string,
    action: () => Promise<string>
  ): Promise<void> {
    if (busy) return;

    busy = true;
    addButton.disabled = true;
    reloadButton.disabled = true;
    message.textContent = progress;

    try {
      message.textContent = await action();
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      message.textContent = detail ? `${failure} ${detail}` : failure;
    } finally {
      busy = false;
      addButton.disabled = false;
      reloadButton.disabled = false;
      renderTable();
    }
  }

  function reload(): void {
    void runAction('Loading customers…', 'List load nahi hui.', async () => {
      await loadCustomers();
      return '';
    });
  }

  search.addEventListener('input', renderTable);
  statusFilter.addEventListener('change', renderTable);
  reloadButton.addEventListener('click', reload);

  addButton.addEventListener('click', () => {
    openAddCustomerModal(newCustomer => {
      void runAction('Saving customer…', 'Customer save confirm nahi hua.', async () => {
        const response = await fetchCustomers({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newCustomer)
        });

        const result = await readResponse(response);
        if (!result.data?.id) throw new Error('Customer ID receive nahi hui.');

        try {
          await loadCustomers();
          return 'Customer Supabase mein save ho gaya.';
        } catch {
          return 'Customer Supabase mein save ho gaya. List update karne ke liye Reload customers dabao.';
        }
      });
    });
  });

  tbody.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('button');
    if (!button) return;

    const id = button.dataset.del;

    if (id) {
      if (busy || !confirm('Is customer ko Supabase se delete karna hai?')) return;

      void runAction('Deleting customer…', 'Delete confirm nahi hua.', async () => {
        await readResponse(await fetchCustomers(
          { method: 'DELETE' },
          `/${encodeURIComponent(id)}`
        ));

        customers = customers.filter(customer => customer.id !== id);
        return 'Customer delete ho gaya.';
      });
      return;
    }

    const customer = customers.find(item => item.id === button.dataset.view);
    if (!customer) return;

    alert([
      customer.name,
      customer.phone,
      customer.email,
      customer.company,
      customer.address,
      `Status: ${customer.status ?? 'Active'}`
    ].filter(Boolean).join('\n'));
  });

  reload();
}