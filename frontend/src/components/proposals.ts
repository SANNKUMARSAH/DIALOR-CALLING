
import {
  getData,
  addItem,
  updateItem,
  deleteItem,
  generateId
} from '../services/storage';

interface Proposal {
  id: string;
  customerName: string;
  company: string;
  title: string;
  service: string;
  description: string;
  amount: number;
  status: 'Draft' | 'Sent' | 'Accepted' | 'Rejected';
  validUntil: string;
  createdAt: string;
}

const STORAGE_KEY = 'proposals';

export function renderProposals(): void {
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

  function getProposals(): Proposal[] {
    return getData<Proposal>(STORAGE_KEY);
  }

  function renderPage(): void {
    const proposals = getProposals();

    const filtered = proposals.filter(proposal => {
      const search = searchText.toLowerCase();

      const matchesSearch =
        proposal.customerName.toLowerCase().includes(search) ||
        proposal.company.toLowerCase().includes(search) ||
        proposal.title.toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === 'All' || proposal.status === statusFilter;

      return matchesSearch && matchesStatus;
    });

    const totalAmount = proposals.reduce((sum, p) => sum + p.amount, 0);
    const acceptedAmount = proposals
      .filter(p => p.status === 'Accepted')
      .reduce((sum, p) => sum + p.amount, 0);

    content!.innerHTML = `
      <div class="module-page">
        <div class="module-header">
          <div>
            <h2>Proposals</h2>
            <p>Create and manage business proposals for your customers.</p>
          </div>
          <button class="primary-btn" id="addProposalBtn">+ Create Proposal</button>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <h3>Total Proposals</h3>
            <h2>${proposals.length}</h2>
          </div>
          <div class="stat-card">
            <h3>Total Value</h3>
            <h2>₹${totalAmount.toLocaleString('en-IN')}</h2>
          </div>
          <div class="stat-card">
            <h3>Accepted Value</h3>
            <h2>₹${acceptedAmount.toLocaleString('en-IN')}</h2>
          </div>
          <div class="stat-card">
            <h3>Pending Proposals</h3>
            <h2>${proposals.filter(p => p.status === 'Sent').length}</h2>
          </div>
        </div>

        <div class="module-toolbar">
          <input
            type="text"
            id="proposalSearch"
            placeholder="Search customer, company or proposal..."
            value="${escapeHTML(searchText)}"
          />

          <select id="proposalStatusFilter">
            ${['All','Draft','Sent','Accepted','Rejected'].map(status => `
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
                <th>Proposal</th>
                <th>Customer</th>
                <th>Service</th>
                <th>Amount</th>
                <th>Valid Until</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length
                  ? filtered.map(proposal => `
                    <tr>
                      <td>
                        <strong>${escapeHTML(proposal.title)}</strong>
                        <br>
                        <small>${escapeHTML(proposal.company)}</small>
                      </td>
                      <td>${escapeHTML(proposal.customerName)}</td>
                      <td>${escapeHTML(proposal.service)}</td>
                      <td>₹${proposal.amount.toLocaleString('en-IN')}</td>
                      <td>${proposal.validUntil ? escapeHTML(proposal.validUntil) : '-'}</td>
                      <td>
                        <span class="status-badge ${proposal.status === 'Accepted' ? 'success' : proposal.status === 'Rejected' ? 'inactive' : ''}">
                          ${proposal.status}
                        </span>
                      </td>
                      <td>
                        <button class="action-btn" data-view="${proposal.id}">View</button>
                        <button class="action-btn" data-edit="${proposal.id}">Edit</button>
                        <button class="action-btn danger" data-delete="${proposal.id}">Delete</button>
                      </td>
                    </tr>
                  `).join('')
                  : '<tr><td colspan="7" style="text-align:center;padding:25px;">No proposals found.</td></tr>'
              }
            </tbody>
          </table>
        </div>

        <div id="proposalFormContainer"></div>
      </div>
    `;

    attachEvents();
  }

  function showForm(proposal?: Proposal): void {
    const container = document.getElementById('proposalFormContainer');
    if (!container) return;

    const isEdit = Boolean(proposal);

    container.innerHTML = `
      <div class="form-card">
        <h3>${isEdit ? 'Edit Proposal' : 'Create New Proposal'}</h3>

        <form id="proposalForm">
          <div class="form-group">
            <label>Proposal Title *</label>
            <input
              id="proposalTitle"
              required
              maxlength="100"
              placeholder="Website Development Proposal"
              value="${escapeHTML(proposal?.title || '')}"
            />
          </div>

          <div class="form-group">
            <label>Customer Name *</label>
            <input
              id="proposalCustomer"
              required
              maxlength="100"
              placeholder="Customer name"
              value="${escapeHTML(proposal?.customerName || '')}"
            />
          </div>

          <div class="form-group">
            <label>Company</label>
            <input
              id="proposalCompany"
              maxlength="100"
              placeholder="Company name"
              value="${escapeHTML(proposal?.company || '')}"
            />
          </div>

          <div class="form-group">
            <label>Service *</label>
            <select id="proposalService" required>
              <option value="">Select Service</option>
              ${[
                'Website Development',
                'E-commerce Development',
                'Custom Software',
                'IT Maintenance',
                'Website Security',
                'Cybersecurity',
                'Other'
              ].map(service => `
                <option value="${service}" ${proposal?.service === service ? 'selected' : ''}>
                  ${service}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Proposal Amount (₹) *</label>
            <input
              type="number"
              id="proposalAmount"
              min="0"
              step="0.01"
              required
              placeholder="Enter amount"
              value="${proposal?.amount ?? ''}"
            />
          </div>

          <div class="form-group">
            <label>Description</label>
            <textarea
              id="proposalDescription"
              rows="4"
              maxlength="2000"
              placeholder="Describe the proposal..."
            >${escapeHTML(proposal?.description || '')}</textarea>
          </div>

          <div class="form-group">
            <label>Valid Until</label>
            <input
              type="date"
              id="proposalValidUntil"
              value="${escapeHTML(proposal?.validUntil || '')}"
            />
          </div>

          <div class="form-group">
            <label>Status</label>
            <select id="proposalStatus">
              ${['Draft','Sent','Accepted','Rejected'].map(status => `
                <option value="${status}" ${proposal?.status === status || (!proposal && status === 'Draft') ? 'selected' : ''}>
                  ${status}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-actions">
            <button type="submit" class="primary-btn">
              ${isEdit ? 'Update Proposal' : 'Save Proposal'}
            </button>
            <button type="button" class="secondary-btn" id="cancelProposal">
              Cancel
            </button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('cancelProposal')?.addEventListener('click', () => {
      container.innerHTML = '';
    });

    document.getElementById('proposalForm')?.addEventListener('submit', event => {
      event.preventDefault();

      const title = (document.getElementById('proposalTitle') as HTMLInputElement).value.trim();
      const customerName = (document.getElementById('proposalCustomer') as HTMLInputElement).value.trim();
      const company = (document.getElementById('proposalCompany') as HTMLInputElement).value.trim();
      const service = (document.getElementById('proposalService') as HTMLSelectElement).value;
      const amount = Number((document.getElementById('proposalAmount') as HTMLInputElement).value);
      const description = (document.getElementById('proposalDescription') as HTMLTextAreaElement).value.trim();
      const validUntil = (document.getElementById('proposalValidUntil') as HTMLInputElement).value;
      const status = (document.getElementById('proposalStatus') as HTMLSelectElement).value as Proposal['status'];

      if (!title || !customerName || !service || !Number.isFinite(amount) || amount <= 0) {
        alert('Please enter valid details in all required fields.');
        return;
      }

      if (proposal) {
        updateItem<Proposal>(STORAGE_KEY, {
          ...proposal,
          title,
          customerName,
          company,
          service,
          amount,
          description,
          validUntil,
          status
        });
      } else {
        addItem<Proposal>(STORAGE_KEY, {
          id: generateId(),
          title,
          customerName,
          company,
          service,
          amount,
          description,
          validUntil,
          status,
          createdAt: new Date().toISOString()
        });
      }

      renderPage();
    });
  }

  function showDetails(proposal: Proposal): void {
    const container = document.getElementById('proposalFormContainer');
    if (!container) return;

    container.innerHTML = `
      <div class="form-card">
        <h3>${escapeHTML(proposal.title)}</h3>
        <p><strong>Customer:</strong> ${escapeHTML(proposal.customerName)}</p>
        <p><strong>Company:</strong> ${escapeHTML(proposal.company || '-')}</p>
        <p><strong>Service:</strong> ${escapeHTML(proposal.service)}</p>
        <p><strong>Amount:</strong> ₹${proposal.amount.toLocaleString('en-IN')}</p>
        <p><strong>Status:</strong> ${escapeHTML(proposal.status)}</p>
        <p><strong>Valid Until:</strong> ${escapeHTML(proposal.validUntil || '-')}</p>
        <p><strong>Description:</strong></p>
        <p>${escapeHTML(proposal.description || '-')}</p>
        <button class="secondary-btn" id="closeProposalDetails">Close</button>
      </div>
    `;

    document.getElementById('closeProposalDetails')?.addEventListener('click', () => {
      container.innerHTML = '';
    });
  }

  function attachEvents(): void {
    document.getElementById('addProposalBtn')?.addEventListener('click', () => showForm());

    document.getElementById('proposalSearch')?.addEventListener('input', event => {
      searchText = (event.target as HTMLInputElement).value;
      renderPage();

      const input = document.getElementById('proposalSearch') as HTMLInputElement;
      input.focus();
      input.setSelectionRange(searchText.length, searchText.length);
    });

    document.getElementById('proposalStatusFilter')?.addEventListener('change', event => {
      statusFilter = (event.target as HTMLSelectElement).value;
      renderPage();
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button => {
      button.addEventListener('click', () => {
        const proposal = getProposals().find(p => p.id === button.dataset.view);
        if (proposal) showDetails(proposal);
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach(button => {
      button.addEventListener('click', () => {
        const proposal = getProposals().find(p => p.id === button.dataset.edit);
        if (proposal) showForm(proposal);
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-delete]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.delete;
        if (!id) return;

        if (confirm('Are you sure you want to delete this proposal?')) {
          deleteItem<Proposal>(STORAGE_KEY, id);
          renderPage();
        }
      });
    });
  }

  renderPage();
}
