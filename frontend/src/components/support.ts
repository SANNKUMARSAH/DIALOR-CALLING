
import {
  getData,
  addItem,
  updateItem,
  deleteItem,
  generateId
} from '../services/storage';

interface SupportTicket {
  id: string;
  ticketNumber: string;
  customerName: string;
  email: string;
  phone: string;
  subject: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  description: string;
  assignedTo: string;
  createdAt: string;
}

const STORAGE_KEY = 'supportTickets';

export function renderSupport(): void {
  const content = document.getElementById('content');
  if (!content) return;

  let searchText = '';
  let statusFilter = 'All';

  function escapeHTML(value: string): string {
    return value.replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char] || char);
  }

  function getTickets(): SupportTicket[] {
    return getData<SupportTicket>(STORAGE_KEY);
  }

  function renderPage(): void {
    const tickets = getTickets();

    const filtered = tickets.filter(ticket => {
      const search = searchText.toLowerCase();

      const matchesSearch =
        ticket.ticketNumber.toLowerCase().includes(search) ||
        ticket.customerName.toLowerCase().includes(search) ||
        ticket.subject.toLowerCase().includes(search) ||
        ticket.phone.includes(search);

      const matchesStatus =
        statusFilter === 'All' || ticket.status === statusFilter;

      return matchesSearch && matchesStatus;
    });

    content!.innerHTML = `
      <div class="module-page">
        <div class="module-header">
          <div>
            <h2>Support Center</h2>
            <p>Manage customer issues, queries and support tickets.</p>
          </div>
          <button class="primary-btn" id="addTicketBtn">+ Create Ticket</button>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <h3>Total Tickets</h3>
            <h2>${tickets.length}</h2>
          </div>
          <div class="stat-card">
            <h3>Open Tickets</h3>
            <h2>${tickets.filter(t => t.status === 'Open').length}</h2>
          </div>
          <div class="stat-card">
            <h3>In Progress</h3>
            <h2>${tickets.filter(t => t.status === 'In Progress').length}</h2>
          </div>
          <div class="stat-card">
            <h3>Resolved</h3>
            <h2>${tickets.filter(t => t.status === 'Resolved' || t.status === 'Closed').length}</h2>
          </div>
        </div>

        <div class="module-toolbar">
          <input
            type="text"
            id="ticketSearch"
            placeholder="Search ticket, customer or phone..."
            value="${escapeHTML(searchText)}"
          />

          <select id="ticketStatusFilter">
            ${['All','Open','In Progress','Resolved','Closed'].map(status => `
              <option value="${status}" ${statusFilter === status ? 'selected' : ''}>
                ${status === 'All' ? 'All Status' : status}
              </option>
            `).join('')}
          </select>
        </div>

        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>Ticket ID</th>
                <th>Customer</th>
                <th>Subject</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length
                  ? filtered.map(ticket => `
                    <tr>
                      <td><strong>${escapeHTML(ticket.ticketNumber)}</strong></td>
                      <td>
                        ${escapeHTML(ticket.customerName)}
                        <br>
                        <small>${escapeHTML(ticket.phone)}</small>
                      </td>
                      <td>${escapeHTML(ticket.subject)}</td>
                      <td>${escapeHTML(ticket.category)}</td>
                      <td>${escapeHTML(ticket.priority)}</td>
                      <td>
                        <span class="status-badge ${ticket.status === 'Resolved' || ticket.status === 'Closed' ? 'success' : ticket.status === 'Open' ? 'inactive' : ''}">
                          ${escapeHTML(ticket.status)}
                        </span>
                      </td>
                      <td>${new Date(ticket.createdAt).toLocaleDateString()}</td>
                      <td>
                        <button class="action-btn" data-view="${ticket.id}">View</button>
                        <button class="action-btn" data-edit="${ticket.id}">Edit</button>
                        <button class="action-btn danger" data-delete="${ticket.id}">Delete</button>
                      </td>
                    </tr>
                  `).join('')
                  : '<tr><td colspan="8" style="text-align:center;padding:25px;">No support tickets found.</td></tr>'
              }
            </tbody>
          </table>
        </div>

        <div id="ticketFormContainer"></div>
      </div>
    `;

    attachEvents();
  }

  function showForm(ticket?: SupportTicket): void {
    const container = document.getElementById('ticketFormContainer');
    if (!container) return;

    const isEdit = Boolean(ticket);

    container.innerHTML = `
      <div class="form-card">
        <h3>${isEdit ? 'Edit Support Ticket' : 'Create Support Ticket'}</h3>

        <form id="ticketForm">
          <div class="form-group">
            <label>Customer Name *</label>
            <input
              id="ticketCustomer"
              required
              maxlength="100"
              value="${escapeHTML(ticket?.customerName || '')}"
              placeholder="Customer name"
            />
          </div>

          <div class="form-group">
            <label>Email</label>
            <input
              type="email"
              id="ticketEmail"
              value="${escapeHTML(ticket?.email || '')}"
              placeholder="customer@example.com"
            />
          </div>

          <div class="form-group">
            <label>Phone Number *</label>
            <input
              type="tel"
              id="ticketPhone"
              required
              value="${escapeHTML(ticket?.phone || '')}"
              placeholder="Enter phone number"
            />
          </div>

          <div class="form-group">
            <label>Issue Subject *</label>
            <input
              id="ticketSubject"
              required
              maxlength="150"
              value="${escapeHTML(ticket?.subject || '')}"
              placeholder="Short issue title"
            />
          </div>

          <div class="form-group">
            <label>Category *</label>
            <select id="ticketCategory" required>
              <option value="">Select Category</option>
              ${[
                'Technical Support',
                'Website Issue',
                'Billing & Payment',
                'Account & Login',
                'IT Maintenance',
                'Cybersecurity',
                'Other'
              ].map(category => `
                <option value="${category}" ${ticket?.category === category ? 'selected' : ''}>
                  ${category}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Priority</label>
            <select id="ticketPriority">
              ${['Low','Medium','High','Urgent'].map(priority => `
                <option value="${priority}" ${ticket?.priority === priority || (!ticket && priority === 'Medium') ? 'selected' : ''}>
                  ${priority}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Status</label>
            <select id="ticketStatus">
              ${['Open','In Progress','Resolved','Closed'].map(status => `
                <option value="${status}" ${ticket?.status === status || (!ticket && status === 'Open') ? 'selected' : ''}>
                  ${status}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Assigned To</label>
            <input
              id="ticketAssigned"
              value="${escapeHTML(ticket?.assignedTo || '')}"
              placeholder="Team member name"
            />
          </div>

          <div class="form-group">
            <label>Issue Description *</label>
            <textarea
              id="ticketDescription"
              rows="4"
              required
              maxlength="2000"
              placeholder="Explain the customer issue..."
            >${escapeHTML(ticket?.description || '')}</textarea>
          </div>

          <div class="form-actions">
            <button type="submit" class="primary-btn">
              ${isEdit ? 'Update Ticket' : 'Create Ticket'}
            </button>
            <button type="button" class="secondary-btn" id="cancelTicket">
              Cancel
            </button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('cancelTicket')?.addEventListener('click', () => {
      container.innerHTML = '';
    });

    document.getElementById('ticketForm')?.addEventListener('submit', event => {
      event.preventDefault();

      const customerName = (document.getElementById('ticketCustomer') as HTMLInputElement).value.trim();
      const email = (document.getElementById('ticketEmail') as HTMLInputElement).value.trim();
      const phone = (document.getElementById('ticketPhone') as HTMLInputElement).value.trim();
      const subject = (document.getElementById('ticketSubject') as HTMLInputElement).value.trim();
      const category = (document.getElementById('ticketCategory') as HTMLSelectElement).value;
      const priority = (document.getElementById('ticketPriority') as HTMLSelectElement).value as SupportTicket['priority'];
      const status = (document.getElementById('ticketStatus') as HTMLSelectElement).value as SupportTicket['status'];
      const assignedTo = (document.getElementById('ticketAssigned') as HTMLInputElement).value.trim();
      const description = (document.getElementById('ticketDescription') as HTMLTextAreaElement).value.trim();

      if (!customerName || !phone || !subject || !category || !description) {
        alert('Please fill all required fields.');
        return;
      }

      const ticketData: SupportTicket = {
        id: ticket?.id || generateId(),
        ticketNumber: ticket?.ticketNumber || `TKT-${Date.now().toString().slice(-8)}`,
        customerName,
        email,
        phone,
        subject,
        category,
        priority,
        status,
        assignedTo,
        description,
        createdAt: ticket?.createdAt || new Date().toISOString()
      };

      if (ticket) {
        updateItem<SupportTicket>(STORAGE_KEY, ticketData);
      } else {
        addItem<SupportTicket>(STORAGE_KEY, ticketData);
      }

      renderPage();
    });
  }

  function showDetails(ticket: SupportTicket): void {
    const container = document.getElementById('ticketFormContainer');
    if (!container) return;

    container.innerHTML = `
      <div class="form-card">
        <h3>Ticket Details - ${escapeHTML(ticket.ticketNumber)}</h3>
        <p><strong>Customer:</strong> ${escapeHTML(ticket.customerName)}</p>
        <p><strong>Email:</strong> ${escapeHTML(ticket.email || '-')}</p>
        <p><strong>Phone:</strong> ${escapeHTML(ticket.phone)}</p>
        <p><strong>Subject:</strong> ${escapeHTML(ticket.subject)}</p>
        <p><strong>Category:</strong> ${escapeHTML(ticket.category)}</p>
        <p><strong>Priority:</strong> ${escapeHTML(ticket.priority)}</p>
        <p><strong>Status:</strong> ${escapeHTML(ticket.status)}</p>
        <p><strong>Assigned To:</strong> ${escapeHTML(ticket.assignedTo || '-')}</p>
        <p><strong>Description:</strong></p>
        <p>${escapeHTML(ticket.description)}</p>
        <button class="secondary-btn" id="closeTicketDetails">Close</button>
      </div>
    `;

    document.getElementById('closeTicketDetails')?.addEventListener('click', () => {
      container.innerHTML = '';
    });
  }

  function attachEvents(): void {
    document.getElementById('addTicketBtn')?.addEventListener('click', () => showForm());

    document.getElementById('ticketSearch')?.addEventListener('input', event => {
      searchText = (event.target as HTMLInputElement).value;
      renderPage();

      const input = document.getElementById('ticketSearch') as HTMLInputElement;
      input.focus();
      input.setSelectionRange(searchText.length, searchText.length);
    });

    document.getElementById('ticketStatusFilter')?.addEventListener('change', event => {
      statusFilter = (event.target as HTMLSelectElement).value;
      renderPage();
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button => {
      button.addEventListener('click', () => {
        const ticket = getTickets().find(t => t.id === button.dataset.view);
        if (ticket) showDetails(ticket);
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach(button => {
      button.addEventListener('click', () => {
        const ticket = getTickets().find(t => t.id === button.dataset.edit);
        if (ticket) showForm(ticket);
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-delete]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.delete;
        if (!id) return;

        if (confirm('Are you sure you want to delete this ticket?')) {
          deleteItem<SupportTicket>(STORAGE_KEY, id);
          renderPage();
        }
      });
    });
  }

  renderPage();
}
