import { mountLiveDialer } from '../liveDialer';
import '../workspace.css';
import { getToken, request, escape, clearWorkspaceSession, type Profile, type Lead } from './api';
import { renderMyWork } from './myWork';
import { renderMyLeads } from './myLeads';
import { renderMyTasks } from './myTasks';
import { renderFollowups } from './followups';
import { renderCallHistory } from './callHistory';
import { renderAiVoiceDialer } from './aiVoiceDialer';

export { clearWorkspaceSession };
export { loginWorkspace, restoreWorkspace } from './api';

export { renderWorkAssignments } from './assignments';

export function renderEmployeeWorkspace(root: HTMLElement, profile: Profile, logout: () => void, adminRoutes: string[]): void {
  root.innerHTML = `
  <div class="employee-workspace">
    <aside class="ws-sidebar">
      <div class="ws-logo"><div class="ws-logo-icon">D</div><div>DIALOR<br/>CALLING</div></div>
      <nav class="ws-nav">
        <button type="button" class="ws-nav-item active" data-ws-nav="mywork">🏠 &nbsp; My Work</button>
        <button type="button" class="ws-nav-item" data-ws-nav="leads">👥 &nbsp; My Leads</button>
        <button type="button" class="ws-nav-item" data-ws-nav="tasks">☑️ &nbsp; My Tasks</button>
        <button type="button" class="ws-nav-item" data-ws-nav="dialer">🎙️ &nbsp; AI Voice Dialer</button>
        <button type="button" class="ws-nav-item" data-ws-nav="followups">📅 &nbsp; Follow-ups</button>
        <button type="button" class="ws-nav-item" data-ws-nav="calls">📞 &nbsp; Call History</button>
      </nav>
      <div class="ws-sidebar-bottom">
        <div class="ws-user">👤 <b>${escape(profile.full_name || profile.email)}</b></div>
        <button type="button" id="workspace-logout">↩ &nbsp; Sign out</button>
      </div>
    </aside>
    <main class="ws-main">
      <div class="ws-main-left">
        <h1 id="ws-title">My Work</h1>
        <section id="employee-work"><p>Loading…</p></section>
      </div>
      <div class="ws-main-right">
        <section class="employee-card dialer-slot" data-live-dialer></section>
        <section class="employee-card" id="ws-followups-card"><h2>Upcoming Follow-ups</h2><p>Loading…</p></section>
      </div>
    </main>
  </div>`;

  const workspace = root.querySelector<HTMLElement>('.employee-workspace')!;
  const work = root.querySelector<HTMLElement>('#employee-work')!;
  const titleEl = root.querySelector<HTMLElement>('#ws-title')!;
  const followCard = root.querySelector<HTMLElement>('#ws-followups-card')!;
  const panel = root.querySelector<HTMLElement>('[data-live-dialer]')!;
  let activeTab = '';
  const rightCol = root.querySelector<HTMLElement>('.ws-main-right')!;
  let dialerLeads = '';

  async function refreshRight() {
    try {
      const leads = await request<Lead[]>('/mine/leads');
      leads.forEach(l => { l.follow_up_date = l.follow_up_date || l.followUpDate || ''; });
      const ups = leads.filter(l => l.follow_up_date).sort((a, b) => a.follow_up_date.localeCompare(b.follow_up_date));
      followCard.innerHTML = `<h2>Upcoming Follow-ups</h2>` + (ups.map(l => `
        <div class="ws-follow-row"><span class="ws-follow-icon">📅</span>
        <div style="flex:1;"><b>${escape(l.name)}</b><br/><span class="ws-muted">${escape(l.notes || 'Follow up')}</span></div>
        <div><span class="ws-date-pill">${escape(l.follow_up_date)}</span></div></div>`).join('') || '<p>No scheduled follow-ups.</p>');
      const snapshot = JSON.stringify(leads.map(({ id, name, phone }) => [id, name, phone]));
      if (snapshot !== dialerLeads && !panel.hasAttribute('data-call-active')) {
        dialerLeads = snapshot;
        mountLiveDialer(panel, getToken(), leads);
      }
    } catch (error) { followCard.textContent = error instanceof Error ? error.message : 'Could not load follow-ups.'; }
  }

  const restrictedRoutes = new Set(adminRoutes.map(route => route.toLowerCase()));
  const routeSegment = (value: string) => value.replace(/^#!?/, '').split(/[/?#]/).filter(Boolean);
  function guardAdminRoute(): boolean {
    if (!workspace.isConnected) return false;
    let locationParts: string[];
    try {
      locationParts = [...routeSegment(decodeURIComponent(location.pathname)), ...routeSegment(decodeURIComponent(location.hash))]
        .map(segment => segment.toLowerCase());
    } catch { return false; }
    if (!locationParts.some(segment => segment === 'admin' || restrictedRoutes.has(segment))) return false;
    activeTab = '';
    rightCol.hidden = true;
    titleEl.textContent = 'Access denied';
    workspace.querySelectorAll('[data-ws-nav]').forEach(button => button.classList.remove('active'));
    work.innerHTML = '<p role="alert">This page is available to administrators only.</p>';
    return true;
  }
  const checkLocation = () => { if (guardAdminRoute()) return; if (!activeTab) void showTab('mywork'); };
  window.addEventListener('hashchange', checkLocation);
  window.addEventListener('popstate', checkLocation);

  async function showTab(tab: string, saved = false, leadId = '') {
    const titles: Record<string, string> = { mywork: 'My Work', dialer: 'AI Voice Dialer', leads: 'My Leads', tasks: 'My Tasks', followups: 'Follow-ups', calls: 'Call History' };
    titleEl.textContent = titles[tab] || 'My Work';
    root.querySelectorAll('[data-ws-nav]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.wsNav === tab));
    activeTab = tab;
    rightCol.hidden = tab !== 'mywork';
    const panel = document.createElement('div');
    work.replaceChildren(panel);
    const reload = () => {
      if (activeTab === tab && panel.isConnected) void showTab(tab, true);
    };
    if (tab === 'mywork') { await renderMyWork(panel); void refreshRight(); }
    if (tab === 'dialer') await renderAiVoiceDialer(panel, leadId);
    if (tab === 'leads') await renderMyLeads(panel, reload);
    if (tab === 'tasks') await renderMyTasks(panel, reload);
    if (tab === 'followups') await renderFollowups(panel);
    if (tab === 'calls') await renderCallHistory(panel, reload);
    const status = panel.querySelector<HTMLElement>('[data-work-status]');
    if (saved && status && !status.textContent) status.textContent = 'Saved.';
    if (activeTab !== tab || !panel.isConnected) return;
    document.querySelector('.ws-main')?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }

  workspace.addEventListener('click', (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const navBtn = target.closest('[data-ws-nav]') as HTMLElement | null;
    if (navBtn) {
      e.preventDefault();
      if (!activeTab) history.replaceState(null, '', '/');
      void showTab(navBtn.dataset.wsNav || 'mywork');
      return;
    }
    if ((target.closest('button') as HTMLElement | null)?.id === 'workspace-logout') { logout(); return; }
    const open = target.closest('[data-open-leads], [data-open-task]');
    if (open) { void showTab(open.hasAttribute('data-open-task') ? 'tasks' : 'leads'); return; }
    const callBtn = target.closest('[data-call-lead]') as HTMLElement | null;
    if (callBtn) {
      e.preventDefault();
      void showTab('dialer', false, callBtn.dataset.callLead);
    }
  });

  const incomingEnded = () => {
    if (!workspace.isConnected) { root.removeEventListener('dialor:incoming-ended', incomingEnded); return; }
    if (activeTab === 'calls') void showTab('calls');
  };
  root.addEventListener('dialor:incoming-ended', incomingEnded);

  checkLocation();
}

export function renderAdminLiveDialer(): void {
  const content = document.getElementById('content');
  if (!content) return;
  content.innerHTML = '<section class="employee-card" data-live-dialer></section>';
  const dialer = content.querySelector<HTMLElement>('[data-live-dialer]')!;
  void request<Lead[]>('/dialer/leads').then(leads => {
    if (!dialer.isConnected) return;
    mountLiveDialer(dialer, getToken(), leads);
    const selected = content.dataset.dialLead;
    const field = dialer.querySelector<HTMLSelectElement>('select[name="leadId"]');
    if (field && selected && leads.some(lead => lead.id === selected)) {
      field.value = selected;
      field.dispatchEvent(new Event('change'));
    }
  }).catch(error => { dialer.textContent = error.message; });
}