
import { getData, addItem, generateId } from '../services/storage';

interface POSItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

interface POSTransaction {
  id: string;
  customerName: string;
  phone: string;
  items: POSItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer';
  paymentStatus: 'Paid' | 'Pending';
  createdAt: string;
}

const STORAGE_KEY = 'posTransactions';

const catalog = [
  { id: 'S001', name: 'Business Website Development', price: 14999 },
  { id: 'S002', name: 'E-commerce Website', price: 24999 },
  { id: 'S003', name: 'IT Maintenance', price: 1999 },
  { id: 'S004', name: 'Website Security Audit', price: 4999 },
  { id: 'S005', name: 'Custom Software Development', price: 29999 },
  { id: 'S006', name: 'Technical Support', price: 999 }
];

function escapeHTML(value: string): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char] || char);
}

function money(value: number): string {
  return '₹' + value.toLocaleString('en-IN', {
    maximumFractionDigits: 2
  });
}

export function renderPos(): void {
  const content = document.getElementById('content');
  if (!content) return;

  let cart: POSItem[] = [];
  let customerName = '';
  let phone = '';
  let discount = 0;
  let paymentMethod: POSTransaction['paymentMethod'] = 'Cash';

  function calculateSubtotal(): number {
    return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }

  function calculateTotal(): number {
    return Math.max(0, calculateSubtotal() - discount);
  }

  function renderCart(): string {
    if (!cart.length) {
      return '<p>Your cart is empty. Select a service to begin.</p>';
    }

    return `
      <table class="table">
        <thead>
          <tr>
            <th>Service</th>
            <th>Price</th>
            <th>Quantity</th>
            <th>Total</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${cart.map(item => `
            <tr data-id="${escapeHTML(item.id)}">
              <td>${escapeHTML(item.name)}</td>
              <td>${money(item.price)}</td>
              <td>
                <button data-action="decrease">-</button>
                ${item.quantity}
                <button data-action="increase">+</button>
              </td>
              <td>${money(item.price * item.quantity)}</td>
              <td><button data-action="remove">Remove</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function renderCheckout(): string {
    const subtotal = calculateSubtotal();
    const total = calculateTotal();

    return `
      <div class="card">
        <h3>Customer Details</h3>
        <form id="pos-form">
          <label>Customer Name:
            <input name="customerName" id="pos-customer" required
              value="${escapeHTML(customerName)}"/>
          </label><br/>

          <label>Phone:
            <input name="phone" id="pos-phone" type="tel"
              value="${escapeHTML(phone)}"/>
          </label><br/>

          <h3>Order Summary</h3>
          <p>Subtotal: <strong>${money(subtotal)}</strong></p>

          <label>Discount (₹):
            <input name="discount" id="pos-discount"
              type="number" min="0" max="${subtotal}"
              step="0.01" value="${discount}"/>
          </label>

          <p>Total: <strong>${money(total)}</strong></p>

          <label>Payment Method:
            <select name="paymentMethod" id="pos-payment">
              ${['Cash', 'UPI', 'Bank Transfer'].map(method =>
                `<option value="${method}" ${paymentMethod === method ? 'selected' : ''}>${method}</option>`
              ).join('')}
            </select>
          </label><br/>

          <button type="submit" class="btn-primary">
            Complete Sale & Generate Receipt
          </button>
        </form>
      </div>
    `;
  }

  function renderPage(): void {
    content!.innerHTML = `
      <h2>Point of Sale (POS)</h2>

      <h3>Select Product / Service</h3>
      <div class="dashboard-cards">
        ${catalog.map(item => `
          <div class="card">
            <h3>${escapeHTML(item.name)}</h3>
            <p><strong>${money(item.price)}</strong></p>
            <button class="btn-primary" data-add="${item.id}">
              Add to Cart
            </button>
          </div>
        `).join('')}
      </div>

      <h3>Shopping Cart</h3>
      ${renderCart()}

      <div id="pos-checkout">
        ${renderCheckout()}
      </div>

      <button class="btn-primary" id="pos-history">
        View Transaction History
      </button>
    `;
  }

  function renderHistory(): void {
    const transactions = getData<POSTransaction>(STORAGE_KEY);

    content!.innerHTML = `
      <h2>POS Transaction History</h2>
      <button class="btn-primary" id="pos-back">Back to POS</button>

      <table class="table">
        <thead>
          <tr>
            <th>Invoice ID</th>
            <th>Customer</th>
            <th>Amount</th>
            <th>Payment</th>
            <th>Date</th>
            <th>Receipt</th>
          </tr>
        </thead>
        <tbody>
          ${transactions.map(transaction => `
            <tr data-id="${escapeHTML(transaction.id)}">
              <td>${escapeHTML(transaction.id)}</td>
              <td>${escapeHTML(transaction.customerName)}</td>
              <td>${money(transaction.total)}</td>
              <td>${escapeHTML(transaction.paymentMethod)}</td>
              <td>${new Date(transaction.createdAt).toLocaleString()}</td>
              <td><button data-action="receipt">View</button></td>
            </tr>
          `).join('') || '<tr><td colspan="6">No transactions found.</td></tr>'}
        </tbody>
      </table>
    `;
  }

  function showReceipt(transaction: POSTransaction): void {
    content!.innerHTML = `
      <div class="card">
        <h2>Sales Receipt</h2>
        <p><strong>Invoice:</strong> ${escapeHTML(transaction.id)}</p>
        <p><strong>Customer:</strong> ${escapeHTML(transaction.customerName)}</p>
        <p><strong>Phone:</strong> ${escapeHTML(transaction.phone)}</p>
        <p><strong>Date:</strong> ${new Date(transaction.createdAt).toLocaleString()}</p>
        <hr/>
        <table class="table">
          <thead>
            <tr><th>Service</th><th>Qty</th><th>Price</th><th>Total</th></tr>
          </thead>
          <tbody>
            ${transaction.items.map(item => `
              <tr>
                <td>${escapeHTML(item.name)}</td>
                <td>${item.quantity}</td>
                <td>${money(item.price)}</td>
                <td>${money(item.price * item.quantity)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <p>Subtotal: ${money(transaction.subtotal)}</p>
        <p>Discount: ${money(transaction.discount)}</p>
        <h3>Grand Total: ${money(transaction.total)}</h3>
        <p>Payment: ${escapeHTML(transaction.paymentMethod)}</p>
        <button class="btn-primary" id="pos-print">Print Receipt</button>
        <button class="btn-primary" id="pos-back-history">Back to History</button>
      </div>
    `;
  }

  content.onclick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const button = target.closest('button') as HTMLButtonElement | null;
    if (!button) return;

    if (button.id === 'pos-history') {
      renderHistory();
      return;
    }

    if (button.id === 'pos-back') {
      renderPage();
      return;
    }

    if (button.id === 'pos-print') {
      window.print();
      return;
    }

    if (button.id === 'pos-back-history') {
      renderHistory();
      return;
    }

    if (button.dataset.add) {
      const product = catalog.find(item => item.id === button.dataset.add);
      if (!product) return;

      const existing = cart.find(item => item.id === product.id);
      if (existing) existing.quantity++;
      else cart.push({ ...product, quantity: 1 });

      renderPage();
      return;
    }

    const action = button.dataset.action;
    const id = button.closest('tr')?.getAttribute('data-id');

    if (action === 'receipt' && id) {
      const transaction = getData<POSTransaction>(STORAGE_KEY)
        .find(item => item.id === id);
      if (transaction) showReceipt(transaction);
      return;
    }

    if (!action || !id) return;

    const item = cart.find(product => product.id === id);
    if (!item) return;

    if (action === 'increase') item.quantity++;
    if (action === 'decrease') item.quantity = Math.max(1, item.quantity - 1);
    if (action === 'remove') cart = cart.filter(product => product.id !== id);

    renderPage();
  };

  content.oninput = (event: Event) => {
    const target = event.target as HTMLInputElement;

    if (target.id === 'pos-customer') customerName = target.value;
    if (target.id === 'pos-phone') phone = target.value;

    if (target.id === 'pos-discount') {
      discount = Math.min(
        calculateSubtotal(),
        Math.max(0, Number(target.value) || 0)
      );
      renderPage();
    }
  };

  content.onchange = (event: Event) => {
    const target = event.target as HTMLSelectElement;
    if (target.id === 'pos-payment') {
      paymentMethod = target.value as POSTransaction['paymentMethod'];
    }
  };

  content.onsubmit = (event: SubmitEvent) => {
    const form = event.target as HTMLFormElement;
    if (form.id !== 'pos-form') return;

    event.preventDefault();

    customerName = (form.elements.namedItem('customerName') as HTMLInputElement).value.trim();
    phone = (form.elements.namedItem('phone') as HTMLInputElement).value.trim();
    paymentMethod = (form.elements.namedItem('paymentMethod') as HTMLSelectElement).value as POSTransaction['paymentMethod'];

    if (!cart.length) {
      alert('Please add at least one service to the cart.');
      return;
    }

    if (!customerName) {
      alert('Customer name is required.');
      return;
    }

    const transaction: POSTransaction = {
      id: 'INV-' + generateId().toUpperCase(),
      customerName,
      phone,
      items: cart.map(item => ({ ...item })),
      subtotal: calculateSubtotal(),
      discount,
      total: calculateTotal(),
      paymentMethod,
      paymentStatus: 'Paid',
      createdAt: new Date().toISOString()
    };

    addItem<POSTransaction>(STORAGE_KEY, transaction);

    alert('Sale saved successfully. Invoice: ' + transaction.id);

    cart = [];
    customerName = '';
    phone = '';
    discount = 0;
    paymentMethod = 'Cash';

    showReceipt(transaction);
  };

  renderPage();
}
