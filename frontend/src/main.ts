import { mountIncomingCalls } from './components/incomingCalls';
import './style.css';

import { renderDashboard } from './components/dashboard';
import { renderCalling as renderAiVoiceCallCenter } from './components/calling';
import { renderContacts as renderContact } from './components/contacts';
import { renderCustomer } from './components/customer';
import { renderProject } from './components/project';
import { renderTask } from './components/task';
import { renderCalendar } from './components/calendar';
import { renderLeads, setAdminSession } from './components/leads';
import { clearWorkspaceSession, loginWorkspace, restoreWorkspace, renderEmployeeWorkspace, renderWorkAssignments, renderAdminLiveDialer } from './components/workspace/workspace';

const routes: Record<string, () => void> = {
  dashboard: renderDashboard,
  aiVoice: renderAiVoiceCallCenter,
  liveDialer: renderAdminLiveDialer,
  contact: renderContact,
  customer: renderCustomer,
  project: renderProject,
  task: renderTask,
  leads: renderLeads,
  assignments: renderWorkAssignments,
  calendar: renderCalendar
};

const menuItems = [
  { route: 'dashboard', icon: '▦', label: 'Dashboard' },
  { route: 'customer', icon: '♙', label: 'Customer' },
  { route: 'project', icon: '▤', label: 'Project' },
  { route: 'task', icon: '✓', label: 'Task' },
  { route: 'leads', icon: '◎', label: 'Leads' },
  { route: 'aiVoice', icon: '☎', label: 'Dialer' },
  { route: 'contact', icon: '♧', label: 'Contact' },
  { route: 'calendar', icon: '▦', label: 'Calendar' }
];

const THEME_KEY = 'dialorTheme';

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);

  const themeButton = document.getElementById('themeToggle');

  if (themeButton) {
    themeButton.innerHTML = theme === 'dark'
      ? '<span class="theme-icon">☀</span><span class="theme-label">Light mode</span>'
      : '<span class="theme-icon">☾</span><span class="theme-label">Dark mode</span>';

    themeButton.setAttribute(
      'aria-label',
      theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
    );
  }

  const themeColor = document.querySelector('meta[name="theme-color"]');

  themeColor?.setAttribute(
    'content',
    theme === 'dark' ? '#101827' : '#edf3ff'
  );
}

function init() {
  const app = document.getElementById('app');
  if (!app) return;

  const savedTheme = localStorage.getItem(THEME_KEY);
  const initialTheme = savedTheme === 'dark' ? 'dark' : 'light';

  app.innerHTML = `
    <div class="app-shell">

      <aside class="sidebar" id="appSidebar">

        <div class="sidebar-brand">
          <div class="brand-logo">D</div>
          <div class="brand-copy">
            <strong>DIALOR</strong>
            <span>CALLING PLATFORM</span>
          </div>
          <button class="mobile-close" id="closeSidebar" aria-label="Close menu">×</button>
        </div>

        <div class="sidebar-caption">WORKSPACE</div>

        <nav class="sidebar-nav" aria-label="Main navigation">
          ${menuItems.map(item => `
            <a href="#${item.route}"
              class="nav-link ${item.route === 'dashboard' ? 'active' : ''}"
              data-route="${item.route}">
              <span class="nav-icon">${item.icon}</span>
              <span class="nav-label">${item.label}</span>
              <span class="nav-active-indicator"></span>
            </a>
          `).join('')}
        </nav>

        <div class="sidebar-bottom">
          <div class="sidebar-status">
            <span class="status-dot"></span>
            <span>System Online</span>
          </div>
          <div class="sidebar-version">DIALOR CALLING · v1.0</div>
        </div>

      </aside>

      <div class="sidebar-backdrop" id="sidebarBackdrop"></div>

      <main class="main">

        <header class="top-header">

          <div class="header-left">
            <button class="menu-toggle" id="menuToggle" aria-label="Open menu">☰</button>

            <button class="back-button" id="backButton" type="button" disabled>
              <span>←</span>
              <span>Back</span>
            </button>

            <div class="header-title">
              <span class="header-eyebrow">WORKSPACE</span>
              <strong id="headerPageTitle">Dashboard</strong>
            </div>
          </div>

          <div class="header-right">
            <div class="header-search">
              <span>⌕</span>
              <input class="search" type="search" placeholder="Search..." aria-label="Search">
              <kbd>⌘ K</kbd>
            </div>

            <button class="theme-toggle" id="themeToggle" type="button">
              <span class="theme-icon">☾</span>
              <span class="theme-label">Dark mode</span>
            </button>

            <div class="header-profile">
              <div class="profile-avatar">D</div>
              <div class="profile-info">
                <strong>Workspace</strong>
                <span>Administrator</span>
              </div>
            </div>
          </div>

        </header>

        <section class="content" id="content"></section>

      </main>
    </div>
  `;

  applyTheme(initialTheme);
  const signOut = document.createElement('button');
  signOut.type = 'button';
  signOut.className = 'btn-primary';
  signOut.textContent = 'Sign out';
  app.querySelector('#appSidebar')?.appendChild(signOut);
  signOut.addEventListener('click', logout);

  const links = app.querySelectorAll<HTMLAnchorElement>('.nav-link');
  const backButton = document.getElementById('backButton');

  let currentRoute = 'dashboard';
  let currentIndex = 0;

  const routeHistory: string[] = ['dashboard'];

  const updateBackButton = () => {
    if (backButton) {
      (backButton as HTMLButtonElement).disabled = currentIndex <= 0;
    }
  };

  const renderRoute = (route: string) => {
    if (!routes[route]) return;

    currentRoute = route;

    links.forEach(link => {
      link.classList.toggle(
        'active',
        link.dataset.route === route
      );
    });

    const selectedItem = menuItems.find(item => item.route === route);
    const pageTitle = document.getElementById('headerPageTitle');

    if (pageTitle && selectedItem) {
      pageTitle.textContent = selectedItem.label;
    }

    routes[route]();

    app.classList.remove('sidebar-open');
    updateBackButton();
  };

  const navigate = (route: string) => {
    if (!routes[route] || route === currentRoute) return;

    routeHistory.splice(currentIndex + 1);
    routeHistory.push(route);
    currentIndex = routeHistory.length - 1;

    window.history.pushState(
      { route, dialorIndex: currentIndex },
      '',
      `#${route}`
    );

    renderRoute(route);
  };

  links.forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();

      const route = link.dataset.route;
      if (route) navigate(route);
    });
  });

  backButton?.addEventListener('click', () => {
    if (currentIndex > 0) {
      window.history.back();
    }
  });

  window.addEventListener('popstate', event => {
    const state = event.state as {
      route?: string;
      dialorIndex?: number;
    } | null;

    const requestedRoute = state?.route || window.location.hash.replace('#', '');
    const route = Object.hasOwn(routes, requestedRoute) ? requestedRoute : 'dashboard';

    if (route !== requestedRoute) {
      window.history.replaceState({ ...state, route }, '', '#dashboard');
    }

    if (typeof state?.dialorIndex === 'number') {
      currentIndex = state.dialorIndex;
    }

    renderRoute(route);
  });

  document.getElementById('themeToggle')?.addEventListener('click', () => {
    const currentTheme =
      document.documentElement.getAttribute('data-theme');

    applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
  });

  document.getElementById('menuToggle')?.addEventListener('click', () => {
    app.classList.toggle('sidebar-open');
  });

  document.getElementById('closeSidebar')?.addEventListener('click', () => {
    app.classList.remove('sidebar-open');
  });

  document.getElementById('sidebarBackdrop')?.addEventListener('click', () => {
    app.classList.remove('sidebar-open');
  });

  const startingRoute = window.location.hash.replace('#', '');
  const initialRoute = Object.hasOwn(routes, startingRoute) ? startingRoute : 'dashboard';

  routeHistory[0] = initialRoute;

  window.history.replaceState(
    { route: initialRoute, dialorIndex: 0 },
    '',
    `#${initialRoute}`
  );

  renderRoute(initialRoute);
}

function logout(): void {
  setAdminSession();
  clearWorkspaceSession();
  window.location.replace(window.location.pathname);
}

function startApp(): void {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <main class="workspace-login-page">
      <form id="workspace-login" class="admin-login-form workspace-login-card" aria-labelledby="workspace-login-title">
        <h1 id="workspace-login-title">DIALOR CALLING</h1>
        <label>Email <input name="email" type="email" autocomplete="username" required></label>
        <label>Password <input name="password" type="password" autocomplete="current-password" required></label>
        <button class="btn-primary" type="submit" disabled>Sign in</button>
        <p class="login-error" role="status"></p>
      </form>
    </main>
  `;
  const form = app.querySelector<HTMLFormElement>('#workspace-login')!;
  const button = form.querySelector<HTMLButtonElement>('button')!;
  const message = form.querySelector<HTMLElement>('[role="status"]')!;
  const enter = (session: Awaited<ReturnType<typeof loginWorkspace>>) => {
    if (session.profile.role === 'admin') {
      setAdminSession(session.token);
      init();
    } else {
      setAdminSession();
      renderEmployeeWorkspace(app, session.profile, logout);
    }
    mountIncomingCalls(app, session.token);
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    message.textContent = '';
    const fields = new FormData(form);
    try {
      enter(await loginWorkspace(String(fields.get('email')), String(fields.get('password'))));
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : 'Sign in failed.';
    } finally {
      button.disabled = false;
    }
  });

  void restoreWorkspace().then(session => {
    if (session) enter(session);
  }).catch(() => {
    clearWorkspaceSession();
    setAdminSession();
  }).finally(() => {
    button.disabled = false;
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}