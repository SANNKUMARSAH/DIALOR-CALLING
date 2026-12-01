
import { getData } from '../services/storage';

interface CallRecord {
  id: string;
  customerName?: string;
  phone?: string;
  status?: string;
  duration?: number;
  createdAt?: string;
  date?: string;
  agentName?: string;
}

interface Lead {
  id: string;
  name?: string;
  status?: string;
  createdAt?: string;
}

interface Sale {
  id: string;
  customerName?: string;
  amount?: number;
  total?: number;
  status?: string;
  createdAt?: string;
}

interface TeamMember {
  id: string;
  name?: string;
  availability?: string;
  callStatus?: string;
  status?: string;
}

type ReportTab = 'Calls' | 'Leads' | 'Sales' | 'Team';

export function renderReport() {
  let activeTab: ReportTab = 'Calls';
  let searchText = '';
  let startDate = '';
  let endDate = '';

  const content = document.getElementById('content');
  if (!content) return;

  const getDate = (item: { createdAt?: string; date?: string }) => {
    const value = item.createdAt || item.date || '';
    if (!value) return '';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? value.substring(0, 10)
      : parsed.toISOString().substring(0, 10);
  };

  const escapeHTML = (value: unknown) =>
    String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char] || char);

  const getCalls = () => getData<CallRecord>('callHistory');
  const getLeads = () => getData<Lead>('leads');
  const getSales = () => getData<Sale>('sales');
  const getTeam = () => getData<TeamMember>('teamMembers');

  const filterByDate = <T extends { createdAt?: string; date?: string }>(
    items: T[]
  ) => items.filter(item => {
    const date = getDate(item);
    if (startDate && date < startDate) return false;
    if (endDate && date > endDate) return false;
    return true;
  });

  const formatDate = (value: string) => {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString('en-IN');
  };

  const formatDuration = (seconds = 0) => {
    const safe = Math.max(0, Number(seconds) || 0);
    const minutes = Math.floor(safe / 60);
    const remaining = safe % 60;
    return `${minutes}m ${remaining}s`;
  };

  const getStatus = (value = '') => value.toLowerCase();

  const renderTabs = () => `
    <div class="report-tabs">
      ${(['Calls', 'Leads', 'Sales', 'Team'] as ReportTab[]).map(tab => `
        <button class="report-tab ${activeTab === tab ? 'active' : ''}"
          data-tab="${tab}">${tab}</button>
      `).join('')}
    </div>
  `;

  const renderFilters = () => `
    <div class="report-filters">
      <input id="reportSearch" type="search"
        placeholder="Search report..." value="${escapeHTML(searchText)}">
      <label>From
        <input id="reportStart" type="date" value="${escapeHTML(startDate)}">
      </label>
      <label>To
        <input id="reportEnd" type="date" value="${escapeHTML(endDate)}">
      </label>
      <button class="btn-primary" id="exportReport">Export CSV</button>
    </div>
  `;

  const renderCallReport = () => {
    const calls = filterByDate(getCalls());
    const filtered = calls.filter(call =>
      `${call.customerName || ''} ${call.phone || ''} ${call.agentName || ''} ${call.status || ''}`
        .toLowerCase().includes(searchText.toLowerCase())
    );

    const answered = filtered.filter(call =>
      ['answered', 'completed', 'connected'].includes(getStatus(call.status))
    ).length;

    const missed = filtered.filter(call =>
      ['missed', 'not answered', 'no answer'].includes(getStatus(call.status))
    ).length;

    const totalDuration = filtered.reduce(
      (sum, call) => sum + (Number(call.duration) || 0), 0
    );

    return `
      <div class="report-stats">
        <div class="report-card"><span>Total Calls</span><h2>${filtered.length}</h2></div>
        <div class="report-card"><span>Answered</span><h2>${answered}</h2></div>
        <div class="report-card"><span>Missed</span><h2>${missed}</h2></div>
        <div class="report-card"><span>Total Duration</span><h2>${formatDuration(totalDuration)}</h2></div>
      </div>
      <div class="report-table-wrap">
        <table class="report-table">
          <thead><tr><th>Customer</th><th>Phone</th><th>Agent</th><th>Status</th><th>Duration</th><th>Date</th></tr></thead>
          <tbody>
            ${filtered.map(call => `
              <tr>
                <td>${escapeHTML(call.customerName || '-')}</td>
                <td>${escapeHTML(call.phone || '-')}</td>
                <td>${escapeHTML(call.agentName || '-')}</td>
                <td>${escapeHTML(call.status || '-')}</td>
                <td>${formatDuration(call.duration)}</td>
                <td>${formatDate(getDate(call))}</td>
              </tr>
            `).join('') || '<tr><td colspan="6">No call records found</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  };

  const renderLeadReport = () => {
    const leads = filterByDate(getLeads());
    const filtered = leads.filter(lead =>
      `${lead.name || ''} ${lead.status || ''}`
        .toLowerCase().includes(searchText.toLowerCase())
    );

    const count = (status: string) =>
      filtered.filter(lead => getStatus(lead.status) === status.toLowerCase()).length;

    return `
      <div class="report-stats">
        <div class="report-card"><span>Total Leads</span><h2>${filtered.length}</h2></div>
        <div class="report-card"><span>New</span><h2>${count('New')}</h2></div>
        <div class="report-card"><span>Converted</span><h2>${count('Converted')}</h2></div>
        <div class="report-card"><span>Lost</span><h2>${count('Lost')}</h2></div>
      </div>
      <div class="report-table-wrap">
        <table class="report-table">
          <thead><tr><th>Lead Name</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            ${filtered.map(lead => `
              <tr>
                <td>${escapeHTML(lead.name || '-')}</td>
                <td>${escapeHTML(lead.status || '-')}</td>
                <td>${formatDate(getDate(lead))}</td>
              </tr>
            `).join('') || '<tr><td colspan="3">No lead records found</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  };

  const renderSalesReport = () => {
    const sales = filterByDate(getSales());
    const filtered = sales.filter(sale =>
      `${sale.customerName || ''} ${sale.status || ''}`
        .toLowerCase().includes(searchText.toLowerCase())
    );

    const revenue = filtered.reduce(
      (sum, sale) => sum + (Number(sale.amount ?? sale.total) || 0), 0
    );

    const completed = filtered.filter(sale =>
      ['completed', 'paid', 'accepted'].includes(getStatus(sale.status))
    ).length;

    const pending = filtered.filter(sale =>
      ['pending', 'draft'].includes(getStatus(sale.status))
    ).length;

    return `
      <div class="report-stats">
        <div class="report-card"><span>Total Sales</span><h2>${filtered.length}</h2></div>
        <div class="report-card"><span>Revenue</span><h2>₹${revenue.toLocaleString('en-IN')}</h2></div>
        <div class="report-card"><span>Completed</span><h2>${completed}</h2></div>
        <div class="report-card"><span>Pending</span><h2>${pending}</h2></div>
      </div>
      <div class="report-table-wrap">
        <table class="report-table">
          <thead><tr><th>Customer</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            ${filtered.map(sale => `
              <tr>
                <td>${escapeHTML(sale.customerName || '-')}</td>
                <td>₹${(Number(sale.amount ?? sale.total) || 0).toLocaleString('en-IN')}</td>
                <td>${escapeHTML(sale.status || '-')}</td>
                <td>${formatDate(getDate(sale))}</td>
              </tr>
            `).join('') || '<tr><td colspan="4">No sales records found</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  };

  const renderTeamReport = () => {
    const members = getTeam().filter(member =>
      `${member.name || ''} ${member.availability || ''}`
        .toLowerCase().includes(searchText.toLowerCase())
    );

    const available = members.filter(m => getStatus(m.availability) === 'available').length;
    const busy = members.filter(m =>
      getStatus(m.availability) === 'busy' ||
      getStatus(m.callStatus) === 'on call'
    ).length;
    const offline = members.filter(m =>
      getStatus(m.availability) === 'offline' ||
      getStatus(m.status) === 'inactive'
    ).length;

    return `
      <div class="report-stats">
        <div class="report-card"><span>Total Members</span><h2>${members.length}</h2></div>
        <div class="report-card"><span>Available</span><h2>${available}</h2></div>
        <div class="report-card"><span>Busy / On Call</span><h2>${busy}</h2></div>
        <div class="report-card"><span>Offline / Inactive</span><h2>${offline}</h2></div>
      </div>
      <div class="report-table-wrap">
        <table class="report-table">
          <thead><tr><th>Employee</th><th>Availability</th><th>Call Status</th><th>Account</th></tr></thead>
          <tbody>
            ${members.map(member => `
              <tr>
                <td>${escapeHTML(member.name || '-')}</td>
                <td>${escapeHTML(member.availability || '-')}</td>
                <td>${escapeHTML(member.callStatus || '-')}</td>
                <td>${escapeHTML(member.status || '-')}</td>
              </tr>
            `).join('') || '<tr><td colspan="4">No team members found</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  };

  const exportCSV = () => {
    let rows: string[][] = [];

    if (activeTab === 'Calls') {
      rows = [
        ['Customer', 'Phone', 'Agent', 'Status', 'Duration', 'Date'],
        ...filterByDate(getCalls())
          .filter(c => `${c.customerName || ''} ${c.phone || ''} ${c.agentName || ''} ${c.status || ''}`.toLowerCase().includes(searchText.toLowerCase()))
          .map(c => [c.customerName || '', c.phone || '', c.agentName || '', c.status || '', String(c.duration || 0), getDate(c)])
      ];
    } else if (activeTab === 'Leads') {
      rows = [
        ['Name', 'Status', 'Date'],
        ...filterByDate(getLeads())
          .filter(l => `${l.name || ''} ${l.status || ''}`.toLowerCase().includes(searchText.toLowerCase()))
          .map(l => [l.name || '', l.status || '', getDate(l)])
      ];
    } else if (activeTab === 'Sales') {
      rows = [
        ['Customer', 'Amount', 'Status', 'Date'],
        ...filterByDate(getSales())
          .filter(s => `${s.customerName || ''} ${s.status || ''}`.toLowerCase().includes(searchText.toLowerCase()))
          .map(s => [s.customerName || '', String(s.amount ?? s.total ?? 0), s.status || '', getDate(s)])
      ];
    } else {
      rows = [
        ['Employee', 'Availability', 'Call Status', 'Account'],
        ...getTeam()
          .filter(m => `${m.name || ''} ${m.availability || ''}`.toLowerCase().includes(searchText.toLowerCase()))
          .map(m => [m.name || '', m.availability || '', m.callStatus || '', m.status || ''])
      ];
    }

    const csv = rows.map(row =>
      row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')
    ).join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeTab.toLowerCase()}-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderPage = () => {
    const reportContent =
      activeTab === 'Calls' ? renderCallReport() :
      activeTab === 'Leads' ? renderLeadReport() :
      activeTab === 'Sales' ? renderSalesReport() :
      renderTeamReport();

    content.innerHTML = `
      <style>
        .report-page{color:#1f2937}
        .report-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:20px}
        .report-heading h2{margin:0;font-size:24px}
        .report-heading p{margin:5px 0 0;color:#6b7280}
        .report-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}
        .report-tab{padding:10px 18px;border:1px solid #e5e7eb;background:#fff;border-radius:8px;cursor:pointer}
        .report-tab.active{background:#2563eb;color:#fff;border-color:#2563eb}
        .report-filters{display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-bottom:20px;padding:16px;background:#fff;border:1px solid #e5e7eb;border-radius:10px}
        .report-filters input{padding:10px;border:1px solid #d1d5db;border-radius:7px;min-width:140px}
        .report-filters label{display:grid;gap:5px;font-size:12px;color:#6b7280}
        .report-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:20px}
        .report-card{background:#fff;padding:18px;border:1px solid #e5e7eb;border-radius:10px}
        .report-card span{font-size:13px;color:#6b7280}
        .report-card h2{font-size:25px;margin:9px 0 0}
        .report-table-wrap{overflow-x:auto;background:#fff;border:1px solid #e5e7eb;border-radius:10px}
        .report-table{width:100%;border-collapse:collapse;min-width:650px}
        .report-table th,.report-table td{text-align:left;padding:13px 15px;border-bottom:1px solid #e5e7eb;font-size:13px}
        .report-table th{background:#f9fafb;color:#6b7280;font-weight:600}
        .report-table tr:last-child td{border-bottom:0}
        @media(max-width:800px){.report-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:480px){.report-stats{grid-template-columns:1fr}.report-filters input{width:100%;box-sizing:border-box}}
      </style>
      <div class="report-page">
        <div class="report-heading">
          <div><h2>Reports & Analytics</h2><p>Track calls, leads, sales and team performance</p></div>
        </div>
        ${renderTabs()}
        ${renderFilters()}
        ${reportContent}
      </div>
    `;

    content.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(button => {
      button.addEventListener('click', () => {
        activeTab = button.dataset.tab as ReportTab;
        renderPage();
      });
    });

    const search = document.getElementById('reportSearch') as HTMLInputElement;
    search.addEventListener('input', () => {
      searchText = search.value;
      const position = search.selectionStart;
      renderPage();
      const updatedSearch = document.getElementById('reportSearch') as HTMLInputElement;
      updatedSearch.focus();
      updatedSearch.setSelectionRange(position, position);
    });

    document.getElementById('reportStart')?.addEventListener('change', event => {
      startDate = (event.target as HTMLInputElement).value;
      renderPage();
    });

    document.getElementById('reportEnd')?.addEventListener('change', event => {
      endDate = (event.target as HTMLInputElement).value;
      renderPage();
    });

    document.getElementById('exportReport')?.addEventListener('click', exportCSV);
  };

  renderPage();
}
