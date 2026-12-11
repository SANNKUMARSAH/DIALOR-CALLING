import { apiBase } from '../services/apiBase';
import * as XLSX from 'xlsx';
import type { Lead, Customer } from '../types/models';
import { getData, setData, addItem, updateItem, deleteItem, generateId } from '../services/storage';
const LEADS_KEY = 'leads';
const CUSTOMERS_KEY = 'customers';
const API_URL = `${apiBase}/api`;

const sources: Lead['source'][] = ['Website', 'Facebook', 'Google', 'Referral', 'Manual', 'Other'];
const statuses: Lead['status'][] = ['New', 'Contacted', 'Interested', 'Follow-up', 'Converted', 'Lost'];
const priorities: Lead['priority'][] = ['Low', 'Medium', 'High'];

const phonePattern = /^\+?\d{7,15}$/;
const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

let searchText = '';
let statusFilter = '';
let sourceFilter = '';
let priorityFilter = '';
const ADMIN_TOKEN_KEY = 'dialor.adminAccessToken';
let adminToken: string | undefined =
  sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? undefined;
function escapeHTML(value: string | null | undefined): string {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  return String(value ?? '').replace(/[&<>"']/g, char => entities[char]);
}

function getLeads(): Lead[] {
  return getData<Lead>(LEADS_KEY);
}

function getFilteredLeads(): Lead[] {
  const query = searchText.trim().toLowerCase();

  return getLeads().filter(lead =>
    [lead.name, lead.phone, lead.email, lead.company]
      .some(value => (value ?? '').toLowerCase().includes(query)) &&
    (!statusFilter || lead.status === statusFilter) &&
    (!sourceFilter || lead.source === sourceFilter) &&
    (!priorityFilter || lead.priority === priorityFilter)
  );
}

function options(values: readonly string[], selected: string): string {
  return values.map(value => `
    <option value="${escapeHTML(value)}" ${value === selected ? 'selected' : ''}>
      ${escapeHTML(value)}
    </option>
  `).join('');
}

function renderRows(leads: Lead[]): string {
  if (!leads.length) {
    return '<tr><td colspan="9" style="text-align:center;padding:25px;">No leads found. Click Add New Lead to create one.</td></tr>';
  }

  return leads.map(lead => {
    const id = escapeHTML(lead.id);

    return `
      <tr>
        <td>${escapeHTML(lead.name)}</td>
        <td>${escapeHTML(lead.phone)}</td>
        <td>${escapeHTML(lead.email)}</td>
        <td>${escapeHTML(lead.company)}</td>
        <td>${escapeHTML(lead.source)}</td>
        <td><span class="status-badge">${escapeHTML(lead.status)}</span></td>
        <td>${escapeHTML(lead.priority)}</td>
        <td>${escapeHTML(lead.followUpDate || '-')}</td>
        <td>
          <button class="btn-primary btn-sm" data-action="view" data-id="${id}">View</button>
          <button class="btn-primary btn-sm" data-action="edit" data-id="${id}">Edit</button>
          <button class="btn-primary btn-sm" data-action="call" data-id="${id}">Call</button>
          <button class="btn-primary btn-sm" data-action="convert" data-id="${id}"
            ${lead.status === 'Converted' ? 'disabled' : ''}>Convert</button>
          <button class="btn-primary btn-sm" data-action="delete" data-id="${id}">Delete</button>
        </td>
      </tr>
    `;
  }).join('');
}

function renderList(): void {
  const leads = getFilteredLeads();
  const body = document.getElementById('leads-table-body');
  const count = document.getElementById('leads-count');

  if (body) body.innerHTML = renderRows(leads);
  if (count) count.textContent = String(leads.length);
}

function showLeadList(): void {
  const content = document.getElementById('content');
  if (!content) return;

  content.innerHTML = `
    <div class="module-header">
      <h2>Lead Management</h2>
      <p>Manage and track your business leads.</p>
    </div>
    <div class="toolbar">
      <input type="search" id="lead-search" class="search"
        placeholder="Search name, phone, email or company" value="${escapeHTML(searchText)}">
      <select id="lead-status-filter">
        <option value="">All Statuses</option>
        ${options(statuses, statusFilter)}
      </select>
      <select id="lead-source-filter">
        <option value="">All Sources</option>
        ${options(sources, sourceFilter)}
      </select>
      <select id="lead-priority-filter">
        <option value="">All Priorities</option>
        ${options(priorities, priorityFilter)}
      </select>
      <button class="btn-primary" data-action="import">📁 Import File</button>
      <input type="file" id="lead-import-file" accept=".csv,.xlsx,.xls" hidden>
      <button class="btn-primary" data-action="add">+ Add New Lead</button>
    </div>
    <p>Total Leads: <strong id="leads-count">0</strong></p>
    <div class="table-container">
      <table class="table">
        <thead>
          <tr>
            <th>Name</th><th>Phone</th><th>Email</th><th>Company</th>
            <th>Source</th><th>Status</th><th>Priority</th><th>Follow-up</th><th>Actions</th>
          </tr>
        </thead>
        <tbody id="leads-table-body"></tbody>
      </table>
    </div>
  `;

  renderList();
}

function renderLeadForm(lead?: Lead): string {
  return `
    <div class="lead-form-container">
      <h2>${lead ? 'Edit Lead' : 'Add New Lead'}</h2>
      <form id="lead-form">
        <input type="hidden" name="id" value="${escapeHTML(lead?.id)}">
        <label>Lead Name *</label>
        <input name="name" value="${escapeHTML(lead?.name)}" required>
        <label>Phone Number *</label>
        <input name="phone" type="tel" value="${escapeHTML(lead?.phone)}" required>
        <label>Email *</label>
        <input name="email" type="email" value="${escapeHTML(lead?.email)}" required>
        <label>Company</label>
        <input name="company" value="${escapeHTML(lead?.company)}">
        <label>Lead Source</label>
        <select name="source">${options(sources, lead?.source ?? 'Manual')}</select>
        <label>Lead Status</label>
        <select name="status">${options(statuses, lead?.status ?? 'New')}</select>
        <label>Priority</label>
        <select name="priority">${options(priorities, lead?.priority ?? 'Medium')}</select>
        <label>Assigned To</label>
        <input name="assignedTo" value="${escapeHTML(lead?.assignedTo)}"
          placeholder="Team member name or ID">
        <label>Follow-up Date</label>
        <input name="followUpDate" type="date" value="${escapeHTML(lead?.followUpDate)}">
        <label>Notes</label>
        <textarea name="notes">${escapeHTML(lead?.notes)}</textarea>
        <button type="submit" class="btn-primary">${lead ? 'Save Changes' : 'Create Lead'}</button>
        <button type="button" class="btn-primary" data-action="back">Cancel</button>
      </form>
    </div>
  `;
}

function renderLeadDetails(lead: Lead): string {
  const fields = {
    Name: lead.name,
    Phone: lead.phone,
    Email: lead.email,
    Company: lead.company,
    Source: lead.source,
    Status: lead.status,
    Priority: lead.priority,
    'Assigned To': lead.assignedTo,
    'Follow-up': lead.followUpDate,
    Notes: lead.notes
  };

  return `
    <div class="lead-details">
      <h2>Lead Details</h2>
      ${Object.entries(fields).map(([label, value]) =>
        `<p><strong>${label}:</strong> ${escapeHTML(value || '-')}</p>`
      ).join('')}
      <button class="btn-primary" data-action="back">Back to Leads</button>
    </div>
  `;
}

interface ApiResult {
  success?: boolean;
  message?: string;
  access_token?: string;
  data?: { id?: string; created_at?: string };
}
async function changeSavedLead(
  id: string,
  method: 'PATCH' | 'DELETE',
  body?: object
): Promise<void> {
  // Supabase leads have UUIDs. Older browser-only leads use local IDs.
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return;

  if (!adminToken) {
    throw new Error('Session expired. Refresh the page and sign in again.');
  }

  const response = await fetch(`${API_URL}/leads/${encodeURIComponent(id)}`, {
    method,
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });

  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Lead request failed (HTTP ${response.status}).`);
  }
}
async function postApi(path: string, body: object, token?: string): Promise<ApiResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('Cannot reach the DIALOR backend. Check that it is running on port 5000.');
  }

  if (token && (response.status === 401 || response.status === 403)) {
    adminToken = undefined;
  }

  const result = await response.json().catch(() => null) as ApiResult | null;

  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `DIALOR API returned HTTP ${response.status}.`);
  }

  return result;
}

export function requestAdminLogin(): Promise<string | undefined> {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'admin-login-dialog';

    dialog.innerHTML = `
      <form class="admin-login-form" novalidate>
        <h2>Admin Login</h2>
        <p>Sign in to access DIALOR.</p>

        <label for="adminEmail">Email</label>
        <input
          id="adminEmail"
          name="email"
          type="email"
          autocomplete="username"
          placeholder="Enter admin email"
          required
        >

        <label for="adminPassword">Password</label>
        <input
          id="adminPassword"
          name="password"
          type="password"
          autocomplete="current-password"
          placeholder="Enter password"
          required
        >

        <p class="login-error" role="alert"></p>

        <div class="login-actions">
          <button type="submit" class="btn-primary">Sign in</button>
          <button type="button" class="login-cancel">Cancel</button>
        </div>
      </form>
    `;

    const form = dialog.querySelector('form')!;
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const errorBox = form.querySelector<HTMLElement>('[role="alert"]')!;

    let token: string | undefined;

    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(token);
    }, { once: true });

    form.querySelector('.login-cancel')!.addEventListener('click', () => {
      dialog.close();
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;

      errorBox.textContent = '';

      const fields = new FormData(form);
      const email = String(fields.get('email') ?? '').trim();
      const password = String(fields.get('password') ?? '');

      if (!email || !password) {
        errorBox.textContent = 'Email and password are required.';
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errorBox.textContent = 'Please enter a valid email address.';
        return;
      }

      submit.disabled = true;
      submit.textContent = 'Signing in...';

      try {
        const result = await postApi('/auth/login', { email, password });
        if (!dialog.open) return;

        if (typeof result.access_token !== 'string' || !result.access_token) {
          throw new Error('Access token not received.');
        }

        token = result.access_token;
        adminToken = token;
        dialog.close();
      } catch (error) {
        errorBox.textContent = error instanceof Error
          ? error.message
          : 'Admin login failed.';
      } finally {
        submit.disabled = false;
        submit.textContent = 'Sign in';
      }
    });

    document.body.appendChild(dialog);
    dialog.showModal();
  });
}

export async function fetchAdminApi(
  path: string,
  options: RequestInit = {}
): Promise<Response | undefined> {
  if (!(await signInAdmin()) || !adminToken) return;

  const send = (token: string) => {
    const headers = new Headers(options.headers);
    headers.set('Authorization', `Bearer ${token}`);

    return fetch(`${API_URL}${path}`, { ...options, headers });
  };

  const token = adminToken;
  const response = await send(token);

  if (response.status !== 401) return response;

  if (adminToken === token) {
    adminToken = undefined;
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }

  if (!(await signInAdmin()) || !adminToken) return;

  const retry = await send(adminToken);

  if (retry.status === 401) {
    adminToken = undefined;
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }

  return retry;
}

export function fetchCustomers(options: RequestInit = {}, path = '') {
  return fetchAdminApi(`/customers${path}`, options);
}

export function setAdminSession(token?: string): void {
  adminToken = token;
  if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  else sessionStorage.removeItem(ADMIN_TOKEN_KEY);
}

export async function signInAdmin(): Promise<boolean> {
  if (adminToken) return true;

  const token = await requestAdminLogin();
  if (!token) return false;

  adminToken = token;
  sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  return true;
}

async function saveLead(form: HTMLFormElement): Promise<void> {
  const fields = new FormData(form);
  const field = (name: string) => String(fields.get(name) ?? '').trim();

  const id = field('id');
  const name = field('name');
  const phone = field('phone');
  const email = field('email');

  if (!name || !phone || !email) {
    throw new Error('Name, phone and email are required.');
  }

  if (!phonePattern.test(phone)) {
    throw new Error('Please enter a valid phone number.');
  }

  if (!emailPattern.test(email)) {
    throw new Error('Please enter a valid email address.');
  }

  const leads = getLeads();
  const duplicate = leads.some(lead =>
    lead.id !== id &&
    (lead.phone === phone || lead.email?.toLowerCase() === email.toLowerCase())
  );

  if (duplicate) {
    throw new Error('A lead with this phone number or email already exists.');
  }

  const previousLead = leads.find(lead => lead.id === id);
  if (id && !previousLead) {
    throw new Error('Lead not found.');
  }

  const lead: Lead = {
    id: id || generateId(),
    name,
    phone,
    email,
    company: field('company'),
    source: (field('source') || 'Manual') as Lead['source'],
    status: (field('status') || 'New') as Lead['status'],
    priority: (field('priority') || 'Medium') as Lead['priority'],
    assignedTo: field('assignedTo'),
    followUpDate: field('followUpDate'),
    notes: field('notes'),
    createdAt: previousLead?.createdAt || new Date().toISOString()
  };

  if (id) {
    await changeSavedLead(id, 'PATCH', {
      name: lead.name,
      phone: lead.phone,
      email: lead.email,
      company: lead.company,
      source: lead.source,
      status: lead.status,
      priority: lead.priority,
      assigned_to: lead.assignedTo,
      follow_up_date: lead.followUpDate,
      notes: lead.notes
    });

    updateItem<Lead>(LEADS_KEY, lead);

    if (form.isConnected) {
      showLeadList();
      alert('Saved.');
    }

    return;
  }

  const token = adminToken;

if (!token) {
  throw new Error('Session expired. Refresh the page and sign in again.');
}

if (!form.isConnected) return;

  const result = await postApi('/leads', {
    name: lead.name,
    phone: lead.phone,
    email: lead.email,
    company: lead.company,
    source: lead.source,
    status: lead.status,
    priority: lead.priority,
    assigned_to: lead.assignedTo,
    follow_up_date: lead.followUpDate,
    notes: lead.notes
  }, token);

  if (!result.data?.id) {
    throw new Error('The API did not return a lead ID. Check Supabase before retrying.');
  }

  addItem<Lead>(LEADS_KEY, {
    ...lead,
    id: result.data.id,
    createdAt: result.data.created_at || lead.createdAt
  });

  if (form.isConnected) {
    alert('Saved.');
    showLeadList();
  }
}

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  const finishRow = () => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = '';
  };

  for (let index = 0; index < text.length; index++) {
    const char = text[index];

    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      row.push(cell.trim());
      cell = '';
    } else if ((char === '\r' || char === '\n') && !quoted) {
      if (char === '\r' && text[index + 1] === '\n') index++;
      finishRow();
    } else {
      cell += char;
    }
  }

  finishRow();
  return rows;
}

async function importLeadRows(rows: string[][]): Promise<void> {
  if (rows.length < 2) {
    alert('File is empty or has no lead records.');
    return;
  }

  const headers = rows[0].map(value => value.replace(/^\uFEFF/, '').trim().toLowerCase());
  const missing = ['name', 'phone', 'email'].filter(value => !headers.includes(value));

  if (missing.length) {
    alert(`Missing required columns: ${missing.join(', ')}`);
    return;
  }

  const leads = getLeads();
  const phones = new Set(leads.map(lead => lead.phone));
  const emails = new Set(leads.map(lead => lead.email?.toLowerCase()));
  let imported = 0;
  let skipped = 0;

  for (const row of rows.slice(1)) {
    if (!row.some(value => value.trim())) continue;

    const field = (column: string) => (row[headers.indexOf(column)] ?? '').trim();
    const name = field('name');
    const phone = field('phone');
    const email = field('email').toLowerCase();

    if (!name || !phonePattern.test(phone) || !emailPattern.test(email) ||
        phones.has(phone) || emails.has(email)) {
      skipped++;
      continue;
    }

    const company = field('company');
    const source = sources.find(value => value.toLowerCase() === field('source').toLowerCase()) ?? 'Manual';
    const status = statuses.find(value => value.toLowerCase() === field('status').toLowerCase()) ?? 'New';
    const priority = priorities.find(value => value.toLowerCase() === field('priority').toLowerCase()) ?? 'Medium';
    const followUpDate = field('followupdate') || field('follow_up_date');
    const notes = field('notes');
    if (!adminToken) throw new Error('Session expired. Sign in again.');
    try {
      const result = await postApi('/leads', {
        name, phone, email, company, source, status, priority, follow_up_date: followUpDate, assigned_to: field('assignedto') || field('assigned_to'), notes
      }, adminToken);
      if (!result.data?.id) throw new Error('Supabase did not return a lead ID.');
      addItem<Lead>(LEADS_KEY, {
        id: result.data.id, name, phone, email, company, source, status, priority, followUpDate, notes,
        assignedTo: field('assignedto') || field('assigned_to'),
        createdAt: result.data.created_at || new Date().toISOString()
      });
    } catch (error) {
      renderList();
      throw new Error(`${imported} leads saved before the import stopped. ${error instanceof Error ? error.message : 'Import failed.'}`);
    }

    phones.add(phone);
    emails.add(email);
    imported++;
  }

  alert(`Successfully imported: ${imported}\nSkipped records: ${skipped}`);
  renderList();
}

async function importFile(file: File): Promise<void> {
  const extension = file.name.split('.').pop()?.toLowerCase();

  if (extension === 'csv') {
    await importLeadRows(parseCSV(await file.text()));
    return;
  }

  if (extension !== 'xlsx' && extension !== 'xls') {
    throw new Error('Only CSV, XLSX and XLS files are supported.');
  }

  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheetName = workbook.SheetNames[0];

  if (!sheetName || !workbook.Sheets[sheetName]) {
    throw new Error('Excel worksheet not found.');
  }

  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
    header: 1,
    defval: '',
    raw: false
  });

  await importLeadRows(rows.map(row => row.map(value => String(value ?? '').trim())));
}

const convertingLeadIds = new Set<string>();

async function convertLeadToCustomer(lead: Lead): Promise<void> {
  if (lead.status === 'Converted' || convertingLeadIds.has(lead.id)) return;

  convertingLeadIds.add(lead.id);

  try {
    const token = adminToken || await requestAdminLogin();
    if (!token) return;

    const response = await fetch(
      `${API_URL}/leads/${encodeURIComponent(lead.id)}/convert`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      }
    );

    if (response.status === 401) adminToken = undefined;

    const result = await response.json().catch(() => null);

    if (!response.ok || !result?.success || !result.data?.id) {
      throw new Error(result?.message || `Convert API returned HTTP ${response.status}.`);
    }

    const saved = result.data;
    const customer: Customer = {
      id: saved.id,
      name: saved.name ?? lead.name,
      phone: saved.phone ?? lead.phone,
      email: saved.email ?? lead.email,
      company: saved.company ?? lead.company,
      address: saved.address ?? '',
      status: 'Active',
      createdAt: saved.created_at ?? new Date().toISOString()
    };

    if (getData<Customer>(CUSTOMERS_KEY).some(item => item.id === customer.id)) {
      updateItem<Customer>(CUSTOMERS_KEY, customer);
    } else {
      addItem<Customer>(CUSTOMERS_KEY, customer);
    }

    updateItem<Lead>(LEADS_KEY, { ...lead, status: 'Converted' });
    showLeadList();
    alert('Lead converted and saved to Supabase.');
  } catch (error) {
    alert(error instanceof Error ? error.message : 'Could not convert the lead.');
  } finally {
    convertingLeadIds.delete(lead.id);
  }
}
function openLeadForm(content: HTMLElement, lead?: Lead): void {
  content.innerHTML = renderLeadForm(lead);

  const form = content.querySelector<HTMLFormElement>('#lead-form');
  if (!form) return;

  form.addEventListener('submit', async event => {
    event.preventDefault();

    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!submit || submit.disabled) return;

    submit.disabled = true;

    try {
      await saveLead(form);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Could not save the lead.');
    } finally {
      submit.disabled = false;
    }
  });
}

interface SupabaseLeadRow {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  company?: string | null;
  source?: string | null;
  status?: string | null;
  priority?: string | null;
  follow_up_date?: string | null;
  notes?: string | null;
  created_at?: string | null;
  assigned_user_id?: string | null;
}

async function loadSavedLeads(content: HTMLElement): Promise<void> {
  const table = content.querySelector('#leads-table-body');
  const token = adminToken;
  if (!table || !token) return;

  try {
    const response = await fetch(`${API_URL}/leads`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    const result = await response.json().catch(() => null) as {
      success?: boolean;
      message?: string;
      data?: SupabaseLeadRow[];
    } | null;

    if (!response.ok || !result?.success || !Array.isArray(result.data)) {
      throw new Error(result?.message || `Could not load leads (HTTP ${response.status}).`);
    }

    if (adminToken !== token) return;

    const localLeads = getLeads();
    const previous = new Map(localLeads.map(lead => [lead.id, lead]));
    const syncedLeads: Lead[] = result.data.map(row => ({
      id: row.id,
      name: row.name,
      phone: row.phone,
      email: row.email ?? '',
      company: row.company ?? '',
      source: sources.find(value => value === row.source) ?? 'Manual',
      status: statuses.find(value => value === row.status) ?? 'New',
      priority: priorities.find(value => value === row.priority) ?? 'Medium',
      assignedTo: row.assigned_user_id === undefined ? previous.get(row.id)?.assignedTo || '' : row.assigned_user_id || '',
      followUpDate: row.follow_up_date ?? '',
      notes: row.notes ?? '',
      createdAt: row.created_at ?? ''
    }));
    const unsynced = localLeads.filter(lead => !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(lead.id));
    setData<Lead>(LEADS_KEY, [...syncedLeads, ...unsynced]);

    if (content.contains(table)) renderList();
  } catch (error) {
    if (content.contains(table)) {
      alert(error instanceof Error ? error.message : 'Could not load saved leads.');
    }
  }
}
export function renderLeads(): void {
  const content = document.getElementById('content');
  if (!content) return;

  searchText = '';
  statusFilter = '';
  sourceFilter = '';
  priorityFilter = '';
  showLeadList();

void loadSavedLeads(content);
  content.oninput = event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.id !== 'lead-search') return;
    searchText = target.value;
    renderList();
  };

  content.onchange = event => {
    const target = event.target;

    if (target instanceof HTMLInputElement && target.id === 'lead-import-file') {
      const file = target.files?.[0];
      target.value = '';

      if (file) {
        void importFile(file).catch((error: unknown) => {
          alert(error instanceof Error ? error.message : 'Unable to import the file.');
        });
      }
      return;
    }

    if (!(target instanceof HTMLSelectElement)) return;

    switch (target.id) {
      case 'lead-status-filter': statusFilter = target.value; break;
      case 'lead-source-filter': sourceFilter = target.value; break;
      case 'lead-priority-filter': priorityFilter = target.value; break;
      default: return;
    }

    renderList();
  };

  content.onclick = event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('button[data-action]');
    if (!button) return;

    const { action, id } = button.dataset;

    if (action === 'import') {
      document.getElementById('lead-import-file')?.click();
      return;
    }

    if (action === 'back') {
      showLeadList();
      return;
    }

    if (action === 'add') {
openLeadForm(content);
      return;
    }

    if (!id) return;
    const lead = getLeads().find(item => item.id === id);
    if (!lead) return;

    switch (action) {
      case 'view':
        content.innerHTML = renderLeadDetails(lead);
        break;
      case 'edit':
        openLeadForm(content, lead);
        break;
      case 'call':
        content.dispatchEvent(new CustomEvent('dialor:dial-lead', { detail: lead.id, bubbles: true }));
        break;
      case 'convert':
convertLeadToCustomer(lead);
        break;
      case 'delete':
  if (confirm(`Delete ${lead.name}?`)) {
    button.disabled = true;

    void changeSavedLead(id, 'DELETE')
      .then(() => {
        deleteItem<Lead>(LEADS_KEY, id);
        if (button.isConnected) showLeadList();
      })
      .catch((error: unknown) => {
        alert(error instanceof Error ? error.message : 'Could not delete the lead.');
      })
      .finally(() => {
        button.disabled = false;
      });
  }
  break;
    }
  };

  content.onsubmit = event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.id !== 'lead-form') return;
    event.preventDefault();

    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!submit || submit.disabled) return;

    submit.disabled = true;

    void saveLead(form)
      .catch((error: unknown) => {
        if (form.isConnected) {
          alert(error instanceof Error ? error.message : 'Could not save the lead.');
        }
      })
      .finally(() => {
        submit.disabled = false;
      });
  };
}