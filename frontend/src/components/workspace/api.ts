const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '') + '/api/auth/workspace';
const TOKEN_KEY = 'dialorWorkspaceToken';
let token = sessionStorage.getItem(TOKEN_KEY);

export type Profile = { id: string; email: string; full_name: string | null; role: 'admin' | 'employee' };
export type Lead = { id: string; name: string; phone: string; status: string; notes: string; follow_up_date: string; followUpDate?: string };
export type Task = { id: string; title: string; description: string; due_date: string; status: string };
export type Call = { customer_name: string; disposition: string; called_at: string; notes: string; provider_status?: string; duration_seconds?: number };

export function getToken() { return token; }
export function clearWorkspaceSession() { token = null; sessionStorage.removeItem(TOKEN_KEY); }

export async function request<T>(path: string, body?: object, method = 'GET'): Promise<T> {
  const res = await fetch(API_URL + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result?.success) {
    if (res.status === 401) clearWorkspaceSession();
    throw new Error(result?.message || `Request failed (HTTP ${res.status})`);
  }
  return (result.data ?? result) as T;
}

export async function loginWorkspace(email: string, password: string) {
  const result = await request<{ user: Profile; access_token: string }>('/login', { email, password }, 'POST');
  token = result.access_token;
  sessionStorage.setItem(TOKEN_KEY, token);
  return { profile: result.user, token };
}
export async function restoreWorkspace() {
  if (!token) return;
  const profile = await request<Profile>('/me');
  if (token) return { profile, token };
}

export const escape = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

export function options(values: string[], current?: string): string {
  const choices = current && !values.includes(current) ? [current, ...values] : values;
  return choices.map(v => `<option${v === current ? ' selected' : ''}>${escape(v)}</option>`).join('');
}

export function statusPill(status: string): string {
  const s = status || 'New';
  const map: Record<string, string> = {
    'New': 'ws-pill ws-pill-blue', 'In Progress': 'ws-pill ws-pill-yellow',
    'Follow-up': 'ws-pill ws-pill-purple', 'Qualified': 'ws-pill ws-pill-green',
    'Contacted': 'ws-pill ws-pill-blue', 'Interested': 'ws-pill ws-pill-green',
    'Completed': 'ws-pill ws-pill-green', 'Review': 'ws-pill ws-pill-yellow',
    'To Do': 'ws-pill ws-pill-blue', 'Lost': 'ws-pill ws-pill-red'
  };
  return `<span class="${map[s] || map['New']}">${escape(s)}</span>`;
}

// Har form isi se chalega — har file me alag bind nahi hoga
export function bindForms(root: HTMLElement, onSave: () => void) {
  root.querySelectorAll('form').forEach(form => {
    form.addEventListener('submit', async e => {
      e.preventDefault(); e.stopPropagation();
      const btn = form.querySelector('button');
      if (!btn || btn.disabled) return;
      btn.disabled = true;
      const status = root.querySelector<HTMLElement>('[data-work-status]');
      try {
        const fields = new FormData(form);
        const body: any = Object.fromEntries(fields);
        if (fields.has('followUpDate')) body.followUpDate = fields.get('followUpDate') || null;
        await request(form.dataset.path!, body, form.dataset.method || 'POST');
        if (status) status.textContent = 'Saved.';
        onSave();
      } catch (err) {
        if (status) status.textContent = err instanceof Error ? err.message : 'Request failed.';
      } finally { btn.disabled = false; }
    });
  });
}