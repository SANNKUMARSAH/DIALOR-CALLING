
import { getData, addItem, updateItem, deleteItem, generateId } from '../services/storage';

interface Sale {
  id: string;
  customerName: string;
  phone: string;
  service: string;
  amount: number;
  paymentStatus: 'Paid' | 'Pending' | 'Partial';
  saleStatus: 'New' | 'In Progress' | 'Completed' | 'Cancelled';
  saleDate: string;
  notes: string;
  createdAt: string;
}

const STORAGE_KEY = 'sales';

function escapeHTML(value: string): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char] || char);
}

function formatMoney(value: number): string {
  return '₹' + value.toLocaleString('en-IN');
}

function renderSalesList(search = '', paymentFilter = ''): string {
  const sales = getData<Sale>(STORAGE_KEY);

  const filtered = sales.filter(sale => {
    const matchesSearch = [
      sale.customerName,
      sale.phone,
      sale.service,
      sale.id
    ].some(value => (value || '').toLowerCase().includes(search.toLowerCase()));

    return matchesSearch &&
      (!paymentFilter || sale.paymentStatus === paymentFilter);
  });

  const totalSales = sales.reduce((sum, sale) =>
    sale.saleStatus === 'Cancelled' ? sum : sum + sale.amount, 0);

  const paidAmount = sales.reduce((sum, sale) =>
    sale.paymentStatus === 'Paid' && sale.saleStatus !== 'Cancelled'
      ? sum + sale.amount : sum, 0);

  const pendingAmount = Math.max(0, totalSales - paidAmount);

  const rows = filtered.map(sale => `
    <tr data-id="${escapeHTML(sale.id)}">
      <td>${escapeHTML(sale.id)}</td>
      <td>${escapeHTML(sale.customerName)}</td>
      <td>${escapeHTML(sale.phone)}</td>
      <td>${escapeHTML(sale.service)}</td>
      <td>${formatMoney(sale.amount)}</td>
      <td>${escapeHTML(sale.paymentStatus)}</td>
      <td>${escapeHTML(sale.saleStatus)}</td>
      <td>${escapeHTML(sale.saleDate)}</td>
      <td>
        <button class="btn-primary btn-sm" data-action="edit">Edit</button>
        <button class="btn-primary btn-sm" data-action="delete">Delete</button>
      </td>
    </tr>
  `).join('');

  return `
    <h2>Sales Management</h2>

    <div class="dashboard-cards">
      <div class="card">
        <h3>Total Sales</h3>
        <h2>${formatMoney(totalSales)}</h2>
      </div>
      <div class="card">
        <h3>Paid Amount</h3>
        <h2>${formatMoney(paidAmount)}</h2>
      </div>
      <div class="card">
        <h3>Pending Amount</h3>
        <h2>${formatMoney(pendingAmount)}</h2>
      </div>
      <div class="card">
        <h3>Total Records</h3>
        <h2>${sales.length}</h2>
      </div>
    </div>

    <div class="toolbar">
      <input id="sales-search" class="search"
        placeholder="Search customer, phone or service..."
        value="${escapeHTML(search)}"/>

      <select id="sales-filter">
        <option value="">All Payments</option>
        ${['Paid', 'Pending', 'Partial'].map(s =>
          `<option value="${s}" ${paymentFilter === s ? 'selected' : ''}>${s}</option>`
        ).join('')}
      </select>

      <button class="btn-primary" id="add-sale">+ Add New Sale</button>
    </div>

    <table class="table">
      <thead>
        <tr>
          <th>Sale ID</th>
          <th>Customer</th>
          <th>Phone</th>
          <th>Service</th>
          <th>Amount</th>
          <th>Payment</th>
          <th>Status</th>
          <th>Date</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${rows || '<tr><td colspan="9">No sales found.</td></tr>'}
      </tbody>
    </table>
  `;
}

function renderSaleForm(sale?: Sale): string {
  return `
    <h2>${sale ? 'Edit Sale' : 'Create New Sale'}</h2>

    <form id="sale-form">
      ${sale ? `<input type="hidden" name="id" value="${escapeHTML(sale.id)}"/>` : ''}

      <label>Customer Name:
        <input name="customerName" required
          value="${escapeHTML(sale?.customerName || '')}"/>
      </label><br/>

      <label>Phone:
        <input type="tel" name="phone" required
          value="${escapeHTML(sale?.phone || '')}"/>
      </label><br/>

      <label>Product / Service:
        <input name="service" required
          value="${escapeHTML(sale?.service || '')}"/>
      </label><br/>

      <label>Sale Amount (₹):
        <input type="number" name="amount" min="0.01" step="0.01" required
          value="${sale?.amount ?? ''}"/>
      </label><br/>

      <label>Payment Status:
        <select name="paymentStatus">
          ${['Paid', 'Pending', 'Partial'].map(s =>
            `<option value="${s}" ${sale?.paymentStatus === s ? 'selected' : ''}>${s}</option>`
          ).join('')}
        </select>
      </label><br/>

      <label>Sale Status:
        <select name="saleStatus">
          ${['New', 'In Progress', 'Completed', 'Cancelled'].map(s =>
            `<option value="${s}" ${sale?.saleStatus === s ? 'selected' : ''}>${s}</option>`
          ).join('')}
        </select>
      </label><br/>

      <label>Sale Date:
        <input type="date" name="saleDate" required
          value="${escapeHTML(sale?.saleDate || new Date().toISOString().slice(0, 10))}"/>
      </label><br/>

      <label>Notes:
        <textarea name="notes">${escapeHTML(sale?.notes || '')}</textarea>
      </label><br/>

      <button type="submit" class="btn-primary">Save Sale</button>
      <button type="button" class="btn-primary" id="cancel-sale">Cancel</button>
    </form>
  `;
}

export function renderSales(): void {
  const content = document.getElementById('content');
  if (!content) return;

  let search = '';
  let paymentFilter = '';

  function showList(): void {
    content!.innerHTML = renderSalesList(search, paymentFilter);
  }

  content.onclick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const button = target.closest('button') as HTMLButtonElement | null;
    if (!button) return;

    if (button.id === 'add-sale') {
      content!.innerHTML = renderSaleForm();
      return;
    }

    if (button.id === 'cancel-sale') {
      showList();
      return;
    }

    const action = button.dataset.action;
    const id = button.closest('tr')?.getAttribute('data-id');
    if (!action || !id) return;

    const sale = getData<Sale>(STORAGE_KEY).find(item => item.id === id);
    if (!sale) return;

    if (action === 'edit') {
      content!.innerHTML = renderSaleForm(sale);
    }

    if (action === 'delete' && confirm(`Delete sale for ${sale.customerName}?`)) {
      deleteItem<Sale>(STORAGE_KEY, id);
      showList();
    }
  };

  content.oninput = (event: Event) => {
    const target = event.target as HTMLInputElement;
    if (target.id !== 'sales-search') return;

    search = target.value;
    const cursor = target.selectionStart;
    showList();

    const input = content!.querySelector('#sales-search') as HTMLInputElement;
    input.focus();
    input.setSelectionRange(cursor, cursor);
  };

  content.onchange = (event: Event) => {
    const target = event.target as HTMLSelectElement;
    if (target.id === 'sales-filter') {
      paymentFilter = target.value;
      showList();
    }
  };

  content.onsubmit = (event: SubmitEvent) => {
    const form = event.target as HTMLFormElement;
    if (form.id !== 'sale-form') return;

    event.preventDefault();

    const data = new FormData(form);
    const id = String(data.get('id') || '');
    const existing = id
      ? getData<Sale>(STORAGE_KEY).find(item => item.id === id)
      : undefined;

    const amount = Number(data.get('amount'));

    if (!String(data.get('customerName') || '').trim()) {
      alert('Customer name is required.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      alert('Please enter a valid sale amount.');
      return;
    }

    const newSale: Sale = {
      id: id || generateId(),
      customerName: String(data.get('customerName') || '').trim(),
      phone: String(data.get('phone') || '').trim(),
      service: String(data.get('service') || '').trim(),
      amount,
      paymentStatus: data.get('paymentStatus') as Sale['paymentStatus'],
      saleStatus: data.get('saleStatus') as Sale['saleStatus'],
      saleDate: String(data.get('saleDate') || ''),
      notes: String(data.get('notes') || '').trim(),
      createdAt: existing?.createdAt || new Date().toISOString()
    };

    if (id) {
      if (!existing) {
        alert('Sale record not found.');
        showList();
        return;
      }
      updateItem<Sale>(STORAGE_KEY, newSale);
    } else {
      addItem<Sale>(STORAGE_KEY, newSale);
    }

    showList();
  };

  showList();
}
