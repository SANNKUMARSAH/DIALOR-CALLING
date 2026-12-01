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

// Admin assignments wali file alag rahegi — yaha sirf employee shell hai
export function renderWorkAssignments() {
  const root = document.getElementById('content');
  if (root) root.innerHTML = '<p>Assignments alag file me hai — admin panel se kholein.</p>';
}

export function renderEmployeeWorkspace(root: HTMLElement, profile: Profile, logout: () => void): void {
  root.innerHTML = `
  <div class="employee-workspace">
    <aside class="ws-sidebar">
      <div class="ws-logo"><div class="ws-logo-icon">D</div><div>DIALOR<br/>CALLING</div></div>
      <nav class="ws-nav">
        <button type="button" class="ws-nav-item active" data-ws-nav="mywork">🏠 &nbsp; My Work</button>
        <button type="button" class="ws-nav-item" data-ws-nav="dialer">🎙️ &nbsp; AI Voice Dialer</button>
        <button type="button" class="ws-nav-item" data-ws-nav="leads">👥 &nbsp; My Leads</button>
        <button type="button" class="ws-nav-item" data-ws-nav="tasks">☑️ &nbsp; My Tasks</button>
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

  const work = root.querySelector<HTMLElement>('#employee-work')!;
  const titleEl = root.querySelector<HTMLElement>('#ws-title')!;
  const followCard = root.querySelector<HTMLElement>('#ws-followups-card')!;
  const panel = root.querySelector<HTMLElement>('[data-live-dialer]')!;
  const rightCol = root.querySelector<HTMLElement>('.ws-main-right')!;
  let dialerMounted = false;

  async function refreshRight() {
    try {
      const leads = await request<Lead[]>('/mine/leads');
      leads.forEach(l => { l.follow_up_date = l.follow_up_date || l.followUpDate || ''; });
      const ups = leads.filter(l => l.follow_up_date).sort((a, b) => a.follow_up_date.localeCompare(b.follow_up_date));
      followCard.innerHTML = `<h2>Upcoming Follow-ups</h2>` + (ups.map(l => `
        <div class="ws-follow-row"><span class="ws-follow-icon">📅</span>
        <div style="flex:1;"><b>${escape(l.name)}</b><br/><span class="ws-muted">${escape(l.notes || 'Follow up')}</span></div>
        <div><span class="ws-date-pill">${escape(l.follow_up_date)}</span></div></div>`).join('') || '<p>No scheduled follow-ups.</p>');
      if (!dialerMounted) { dialerMounted = true; mountLiveDialer(panel, getToken(), leads); }
      else {
        const sel = panel.querySelector<HTMLSelectElement>('select[name="leadId"]');
        if (sel) { const keep = sel.value; sel.innerHTML = leads.map(l => `<option value="${escape(l.id)}">${escape(l.name)}</option>`).join(''); if (leads.some(l => l.id === keep)) sel.value = keep; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      }
    } catch { /* right side fail hone pe left tab nahi rukega */ }
  }

  async function showTab(tab: string) {
    const titles: Record<string, string> = { mywork: 'My Work', dialer: 'AI Voice Dialer', leads: 'My Leads', tasks: 'My Tasks', followups: 'Follow-ups', calls: 'Call History' };
    titleEl.textContent = titles[tab] || 'My Work';
    root.querySelectorAll('[data-ws-nav]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.wsNav === tab));
    // Dialer tab pe right wala chhota dialer chhupao — warna 2 dialer dikhenge
    if (rightCol) rightCol.style.display = tab === 'dialer' ? 'none' : '';
    // Har baar box khaali karke sirf us tab ki file chalao — purana module kabhi neeche nahi aayega
    work.innerHTML = '';
    if (tab === 'mywork') await renderMyWork(work);
    if (tab === 'dialer') await renderAiVoiceDialer(work);
    if (tab === 'leads') await renderMyLeads(work, () => { void showTab('leads'); void refreshRight(); });
    if (tab === 'tasks') await renderMyTasks(work, () => void showTab('tasks'));
    if (tab === 'followups') await renderFollowups(work);
    if (tab === 'calls') await renderCallHistory(work, () => void showTab('calls'));
    document.querySelector('.ws-main')?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }

  root.addEventListener('click', (e: MouseEvent) => {
    e.stopPropagation();
    const target = e.target as HTMLElement;
    const navBtn = target.closest('[data-ws-nav]') as HTMLElement | null;
    if (navBtn) { e.preventDefault(); void showTab(navBtn.dataset.wsNav || 'mywork'); return; }
    if ((target.closest('button') as HTMLElement | null)?.id === 'workspace-logout') { logout(); return; }
    const callBtn = target.closest('[data-call-lead]') as HTMLElement | null;
    if (callBtn) {
      e.preventDefault();
      // Leads table ka 📞 daba to seedha AI Voice Dialer tab khol de
      const leadId = callBtn.dataset.callLead || '';
      void showTab('dialer').then(() => {
        // AI Voice Dialer ke full select me lead set karo (not the small right-side dialer)
        const dialerSel = work.querySelector<HTMLSelectElement>('[data-dialer-lead]');
        if (dialerSel && leadId) {
          dialerSel.value = leadId;
          dialerSel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
    }
  }, true);
  root.addEventListener('submit', e => e.stopPropagation(), true);
  root.addEventListener('change', e => e.stopPropagation(), true);

  void showTab('mywork');
  void refreshRight();
}

export function renderAdminLiveDialer(): void {
  const content = document.getElementById('content');
  if (!content) return;
  content.innerHTML = '<section class="employee-card" data-live-dialer></section>';
  mountLiveDialer(content.querySelector<HTMLElement>('[data-live-dialer]')!, getToken());
}