import { mountLiveDialer } from './liveDialer';
import './workspace.css';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '') + '/api/auth/workspace';
const TOKEN_KEY = 'dialorWorkspaceToken';

type Profile = { id: string; email: string; full_name: string | null; role: 'admin' | 'employee' };
let token = sessionStorage.getItem(TOKEN_KEY);

async function request<T>(path: string, body?: object, method = 'GET'): Promise<T> {
  const response = await fetch(API_URL + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    if (response.status === 401) clearWorkspaceSession();
    throw new Error(result?.message || `Workspace request failed (HTTP ${response.status}).`);
  }
  return (result.data ?? result) as T;
}

export function clearWorkspaceSession(): void {
  token = null;
  sessionStorage.removeItem(TOKEN_KEY);
}

export async function restoreWorkspace(): Promise<{ profile: Profile; token: string } | undefined> {
  if (!token) return;
  const profile = await request<Profile>('/me');
  if (token) return { profile, token };
}

export async function loginWorkspace(email: string, password: string) {
  const result = await request<{ user: Profile; access_token: string }>('/login', { email, password }, 'POST');
  token = result.access_token;
  sessionStorage.setItem(TOKEN_KEY, token);
  return { profile: result.user, token };
}

const escape = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);

function options(values: string[], current?: string): string {
  const choices = current && !values.includes(current) ? [current, ...values] : values;
  return choices.map(value => `<option${value === current ? ' selected' : ''}>${escape(value)}</option>`).join('');
}

function bind(
  root: HTMLElement,
  mutator: (form: HTMLFormElement, fields: FormData) => Promise<void>
): void {
  root.querySelectorAll('form').forEach(form => {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      if (!button || button.disabled) return;
      button.disabled = true;
      const message = root.querySelector<HTMLElement>('[role="status"]');
      try {
        await mutator(form, new FormData(form));
      } catch (error) {
        if (message) message.textContent = error instanceof Error ? error.message : 'Request failed.';
      } finally {
        button.disabled = false;
      }
    });
  });
}

type Assignment = { id: string; title?: string; name?: string; assigned_user_id: string | null };

export function renderWorkAssignments(): void {
  const root = document.getElementById('content');
  if (!root) return;
  root.innerHTML = '<p role="status">Loading work assignments…</p>';
  const marker = root.firstChild;

  async function load(): Promise<void> {
    const [employees, leads, tasks] = await Promise.all([
      request<Profile[]>('/employees'),
      request<Assignment[]>('/assignments/leads'),
      request<Assignment[]>('/assignments/tasks')
    ]);
    if (!root || !marker?.isConnected) return;
    const employeeOptions = (id: string | null) => employees.map(employee =>
      `<option value="${escape(employee.id)}"${employee.id === id ? ' selected' : ''}>${escape(employee.full_name || employee.email)}</option>`
    ).join('');
    const cards = (table: 'leads' | 'tasks', records: Assignment[]) => records.map(record => `
      <form class="card" data-path="/assignments/${table}/${escape(record.id)}">
        <label>${escape(record.name ?? record.title)}
          <select name="employeeId"><option value="">Unassigned</option>${employeeOptions(record.assigned_user_id)}</select>
        </label><button class="btn-primary">Save assignment</button>
      </form>
    `).join('') || '<p>No records yet.</p>';

    root.innerHTML = `
      <h2>Employees and Assignments</h2><p role="status"></p>
      <form class="card" data-path="/employees">
        <p>Create the sign-in account in Supabase Authentication, then link its User UID here.</p>
        <label>Auth User UID <input name="userId" required></label>
        <label>Employee name <input name="fullName" maxlength="200" required></label>
        <button class="btn-primary">Add employee</button>
      </form>
      <h3>Leads</h3>${cards('leads', leads)}
      <h3>Tasks</h3>${cards('tasks', tasks)}
    `;
    bind(root, async (form, fields) => {
      if (form.dataset.path === '/employees') {
        await request('/employees', Object.fromEntries(fields), 'POST');
        if (form.isConnected) renderWorkAssignments();
      } else {
        await request(form.dataset.path!, { employeeId: fields.get('employeeId') || null }, 'PATCH');
        const status = root.querySelector<HTMLElement>('[role="status"]');
        if (form.isConnected && status) status.textContent = 'Assignment saved.';
      }
    });
  }

  void load().catch(error => {
    if (marker?.isConnected) marker.textContent = error.message;
  });
}

type Lead = { id: string; name: string; phone: string; status: string; notes: string; follow_up_date: string };
type Task = { id: string; title: string; description: string; due_date: string; status: string };
type Call = { customer_name: string; disposition: string; called_at: string; notes: string; provider_status?: string; duration_seconds?: number };

export function renderEmployeeWorkspace(root: HTMLElement, profile: Profile, logout: () => void): void {
  root.innerHTML = `
    <main class="employee-workspace">
      <header class="employee-header">
        <div><h1>My Work</h1><p>${escape(profile.full_name || profile.email)}</p></div>
        <button class="btn-primary" id="workspace-logout">Sign out</button>
      </header>
      <section id="employee-work"><p role="status">Loading your work…</p></section>
    </main>
  `;
  root.querySelector('#workspace-logout')?.addEventListener('click', logout);
  const work = root.querySelector<HTMLElement>('#employee-work')!;

  async function load(): Promise<void> {
    const [leads, tasks, calls] = await Promise.all([
      request<Lead[]>('/mine/leads'), request<Task[]>('/mine/tasks'), request<Call[]>('/mine/calls')
    ]);
    if (!work.isConnected) return;
    const followUps = leads.filter(lead => lead.follow_up_date)
      .sort((a, b) => a.follow_up_date.localeCompare(b.follow_up_date));
    const activePanel = work.querySelector<HTMLElement>('[data-live-dialer][data-call-active]');
    work.innerHTML = `
      <p role="status" data-work-status></p>
      <div class="employee-overview">
        <div><strong>${leads.length}</strong><span>Assigned leads</span></div>
        <div><strong>${tasks.length}</strong><span>Assigned tasks</span></div>
        <div><strong>${followUps.length}</strong><span>Scheduled follow-ups</span></div>
      </div>
      <section class="employee-card" data-live-dialer></section>
      <div class="employee-grid">
      <section class="employee-card"><h2>My Leads</h2>
      <form class="card" data-path="/mine/leads" data-method="POST">
        <label>Name <input name="name" maxlength="200" required></label>
        <label>Phone <input name="phone" type="tel" maxlength="19" required></label>
        <button class="btn-primary">Add Lead</button>
      </form>
      ${leads.map(lead => `
        <form class="card" data-path="/mine/leads/${escape(lead.id)}" data-method="PATCH">
          <h3>${escape(lead.name)}</h3><p>${escape(lead.phone)}</p>
          <label>Status <select name="status">${options(['New', 'Contacted', 'Interested', 'Follow-up', 'Lost'], lead.status)}</select></label>
          <label>Notes <textarea name="notes" maxlength="10000">${escape(lead.notes)}</textarea></label>
          <label>Follow-up <input name="followUpDate" type="date" value="${escape(lead.follow_up_date)}"></label>
          <button class="btn-primary">Save Lead</button>
        </form>
      `).join('')}
      </section><section class="employee-card"><h2>My Tasks</h2>
      ${tasks.map(task => `
        <form class="card" data-path="/mine/tasks/${escape(task.id)}" data-method="PATCH">
          <h3>${escape(task.title)}</h3><p>${escape(task.description)}</p><p>Due ${escape(task.due_date || '—')}</p>
          <label>Status <select name="status">${options(['To Do', 'In Progress', 'Review', 'Completed'], task.status === 'Pending' ? 'To Do' : task.status)}</select></label>
          <button class="btn-primary">Save Task</button>
        </form>
      `).join('') || '<p>No assigned tasks.</p>'}
      </section><section class="employee-card"><h2>My Follow-ups</h2>
      <ul>${followUps.map(lead => `<li>${escape(lead.follow_up_date)} · ${escape(lead.name)}</li>`).join('') || '<li>No scheduled follow-ups.</li>'}</ul>
      </section><section class="employee-card">
      <header class="employee-header"><h2>My Call History</h2><button type="button" data-refresh-history>Refresh</button></header>
      ${leads.length ? `
        <form class="card" data-path="/mine/calls" data-method="POST">
          <label>Lead <select name="leadId">${leads.map(lead => `<option value="${escape(lead.id)}">${escape(lead.name)}</option>`).join('')}</select></label>
          <label>Disposition <select name="disposition">${options(['Interested', 'Not Interested', 'Follow-up Required', 'No Answer', 'Busy'])}</select></label>
          <label>Notes <textarea name="notes" maxlength="10000"></textarea></label>
          <button class="btn-primary">Save Call Log</button>
        </form>
      ` : ''}
      <ul data-call-history>${callHistory(calls)}</ul>
      </section></div>
    `;
    bind(work, async (form, fields) => {
      const body = Object.fromEntries(fields);
      await request(form.dataset.path!, {
        ...body, ...(fields.has('followUpDate') ? { followUpDate: fields.get('followUpDate') || null } : {})
      }, form.dataset.method);
      if (!work.isConnected) return;
      await load();
      const status = work.querySelector<HTMLElement>('[data-work-status], [role="status"]');
      if (status) status.textContent = 'Saved.';
    });
    const panel = work.querySelector<HTMLElement>('[data-live-dialer]')!;
    if (activePanel) panel.replaceWith(activePanel);
    else mountLiveDialer(panel, token, leads);
    work.querySelector('[data-refresh-history]')?.addEventListener('click', async () => {
      const history = work.querySelector<HTMLElement>('[data-call-history]')!;
      try {
        history.innerHTML = callHistory(await request<Call[]>('/mine/calls'));
      } catch (error) {
        history.textContent = error instanceof Error ? error.message : 'Could not load history.';
      }
    });
  }

  void load().catch(error => {
    const status = work.querySelector<HTMLElement>('[data-work-status], [role="status"]');
    if (status) status.textContent = error.message;
  });
}

function callHistory(calls: Call[]): string {
  return calls.map(call => {
    const date = new Date(call.called_at);
    const when = Number.isFinite(date.getTime()) ? date.toLocaleString('en-IN') : '—';
    return `<li><strong>${escape(call.customer_name || 'Unknown contact')}</strong>
      <span>${escape(when)} · ${escape(call.provider_status || call.disposition || 'Logged')}
      ${call.duration_seconds != null ? ` · ${escape(call.duration_seconds)}s` : ''}</span>
      ${call.notes ? `<span>${escape(call.notes)}</span>` : ''}</li>`;
  }).join('') || '<li>No call logs yet.</li>';
}

export function renderAdminLiveDialer(): void {
  const content = document.getElementById('content');
  if (!content) return;
  content.innerHTML = '<section class="employee-card" data-live-dialer></section>';
  mountLiveDialer(content.querySelector<HTMLElement>('[data-live-dialer]')!, token);
}
