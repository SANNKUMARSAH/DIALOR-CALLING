
import { getData, setData } from '../services/storage';

interface AppSettings {
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyAddress: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  countryCode: string;
  callAlert: number;
  callNotifications: boolean;
  leadNotifications: boolean;
  taskNotifications: boolean;
  emailNotifications: boolean;
}

const SETTINGS_KEY = 'dialorSettings';

const defaultSettings: AppSettings = {
  companyName: 'DIALOR CALLING',
  companyEmail: '',
  companyPhone: '',
  companyAddress: '',
  userName: '',
  userEmail: '',
  userPhone: '',
  countryCode: '+91',
  callAlert: 60,
  callNotifications: true,
  leadNotifications: true,
  taskNotifications: true,
  emailNotifications: false
};

export function renderSettings() {
  const content = document.getElementById('content');
  if (!content) return;

  const saved = getData<AppSettings>(SETTINGS_KEY);
  let settings: AppSettings = {
    ...defaultSettings,
    ...(saved[0] || {})
  };

  let activeTab = 'Company';

  const escapeHTML = (value: unknown) =>
    String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char] || char);

  const saveSettings = () => {
    setData<AppSettings>(SETTINGS_KEY, [settings]);
  };

  const showMessage = (message: string) => {
    const messageBox = document.getElementById('settingsMessage');
    if (!messageBox) return;

    messageBox.textContent = message;
    messageBox.style.display = 'block';

    setTimeout(() => {
      messageBox.style.display = 'none';
    }, 2500);
  };

  const renderTabs = () => {
    const tabs = ['Company', 'Profile', 'Calling', 'Notifications', 'Security', 'Data'];

    return `
      <div class="settings-tabs">
        ${tabs.map(tab => `
          <button class="settings-tab ${activeTab === tab ? 'active' : ''}"
            data-tab="${tab}">${tab}</button>
        `).join('')}
      </div>
    `;
  };

  const renderCompany = () => `
    <div class="settings-section">
      <h3>Company Information</h3>
      <p>Manage your company details.</p>

      <form id="companyForm">
        <div class="settings-grid">
          <label>Company Name
            <input name="companyName" required value="${escapeHTML(settings.companyName)}">
          </label>

          <label>Company Email
            <input name="companyEmail" type="email" value="${escapeHTML(settings.companyEmail)}">
          </label>

          <label>Company Phone
            <input name="companyPhone" type="tel" value="${escapeHTML(settings.companyPhone)}">
          </label>

          <label>Company Address
            <input name="companyAddress" value="${escapeHTML(settings.companyAddress)}">
          </label>
        </div>

        <button class="btn-primary" type="submit">Save Company Details</button>
      </form>
    </div>
  `;

  const renderProfile = () => `
    <div class="settings-section">
      <h3>My Profile</h3>
      <p>Manage your personal account information.</p>

      <form id="profileForm">
        <div class="settings-grid">
          <label>Full Name
            <input name="userName" required value="${escapeHTML(settings.userName)}">
          </label>

          <label>Email Address
            <input name="userEmail" type="email" value="${escapeHTML(settings.userEmail)}">
          </label>

          <label>Phone Number
            <input name="userPhone" type="tel" value="${escapeHTML(settings.userPhone)}">
          </label>
        </div>

        <button class="btn-primary" type="submit">Save Profile</button>
      </form>
    </div>
  `;

  const renderCalling = () => `
    <div class="settings-section">
      <h3>Calling Preferences</h3>
      <p>Configure default calling preferences.</p>

      <form id="callingForm">
        <div class="settings-grid">
          <label>Default Country Code
            <select name="countryCode">
              <option value="+91" ${settings.countryCode === '+91' ? 'selected' : ''}>India (+91)</option>
              <option value="+1" ${settings.countryCode === '+1' ? 'selected' : ''}>USA (+1)</option>
              <option value="+44" ${settings.countryCode === '+44' ? 'selected' : ''}>UK (+44)</option>
              <option value="+971" ${settings.countryCode === '+971' ? 'selected' : ''}>UAE (+971)</option>
            </select>
          </label>

          <label>Call Duration Alert (Seconds)
            <input name="callAlert" type="number" min="0"
              value="${settings.callAlert}">
          </label>
        </div>

        <button class="btn-primary" type="submit">Save Calling Settings</button>
      </form>
    </div>
  `;

  const renderNotifications = () => `
    <div class="settings-section">
      <h3>Notification Preferences</h3>
      <p>Choose which notifications you want to receive.</p>

      <form id="notificationForm">
        <div class="settings-options">
          <label>
            <span><strong>Call Notifications</strong><small>Updates about calls</small></span>
            <input type="checkbox" name="callNotifications"
              ${settings.callNotifications ? 'checked' : ''}>
          </label>

          <label>
            <span><strong>Lead Notifications</strong><small>New and updated leads</small></span>
            <input type="checkbox" name="leadNotifications"
              ${settings.leadNotifications ? 'checked' : ''}>
          </label>

          <label>
            <span><strong>Task Notifications</strong><small>Task reminders and updates</small></span>
            <input type="checkbox" name="taskNotifications"
              ${settings.taskNotifications ? 'checked' : ''}>
          </label>

          <label>
            <span><strong>Email Notifications</strong><small>Email notification preference</small></span>
            <input type="checkbox" name="emailNotifications"
              ${settings.emailNotifications ? 'checked' : ''}>
          </label>
        </div>

        <button class="btn-primary" type="submit">Save Notifications</button>
      </form>
    </div>
  `;

  const renderSecurity = () => `
    <div class="settings-section">
      <h3>Security Settings</h3>
      <p>Account security options.</p>

      <div class="security-notice">
        <strong>Password Management</strong>
        <p>Password changes require a secure backend authentication system.
        This demo currently does not change or store passwords.</p>
      </div>

      <div class="security-item">
        <div>
          <strong>Account Protection</strong>
          <small>Use a strong password and keep your account credentials private.</small>
        </div>
        <span class="settings-status">Basic</span>
      </div>

      <div class="security-item">
        <div>
          <strong>Two-Factor Authentication</strong>
          <small>Additional login verification can be integrated later.</small>
        </div>
        <span class="settings-status">Not Configured</span>
      </div>
    </div>
  `;

  const renderData = () => `
    <div class="settings-section">
      <h3>Data Management</h3>
      <p>Export your locally stored DIALOR CALLING data.</p>

      <div class="data-option">
        <div>
          <strong>Export Application Data</strong>
          <small>Download saved customer, lead, call and other module data as JSON.</small>
        </div>
        <button class="btn-primary" id="exportData">Export Data</button>
      </div>

      <div class="data-option">
        <div>
          <strong>Storage Information</strong>
          <small>Current demo data is saved in this browser's local storage.</small>
        </div>
        <span class="settings-status">Local Storage</span>
      </div>
    </div>
  `;

  const renderActiveSection = () => {
    switch (activeTab) {
      case 'Company': return renderCompany();
      case 'Profile': return renderProfile();
      case 'Calling': return renderCalling();
      case 'Notifications': return renderNotifications();
      case 'Security': return renderSecurity();
      case 'Data': return renderData();
      default: return renderCompany();
    }
  };

  const renderPage = () => {
    content.innerHTML = `
      <style>
        .settings-page{color:#1f2937}
        .settings-heading{margin-bottom:20px}
        .settings-heading h2{font-size:24px;margin:0}
        .settings-heading p{color:#6b7280;margin:6px 0 0}
        .settings-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}
        .settings-tab{padding:10px 17px;border:1px solid #e5e7eb;background:#fff;border-radius:8px;cursor:pointer}
        .settings-tab.active{background:#2563eb;color:#fff;border-color:#2563eb}
        .settings-section{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:22px}
        .settings-section h3{margin:0 0 6px;font-size:18px}
        .settings-section>p{color:#6b7280;font-size:13px;margin:0 0 22px}
        .settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-bottom:22px}
        .settings-grid label{display:grid;gap:7px;font-size:13px;font-weight:600}
        .settings-grid input,.settings-grid select{width:100%;box-sizing:border-box;padding:11px;border:1px solid #d1d5db;border-radius:7px;font-size:14px;background:#fff}
        .settings-options{margin-bottom:22px}
        .settings-options label{display:flex;justify-content:space-between;align-items:center;gap:15px;padding:15px 0;border-bottom:1px solid #e5e7eb}
        .settings-options label span{display:grid;gap:5px}
        .settings-options small,.security-item small,.data-option small{display:block;color:#6b7280;font-size:12px;margin-top:5px}
        .settings-options input{width:18px;height:18px;accent-color:#2563eb}
        .security-notice{background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:15px;margin-bottom:18px}
        .security-notice p{font-size:13px;color:#4b5563;margin:7px 0 0}
        .security-item,.data-option{display:flex;justify-content:space-between;align-items:center;gap:15px;padding:16px 0;border-bottom:1px solid #e5e7eb}
        .settings-status{font-size:12px;padding:6px 10px;background:#f3f4f6;border-radius:20px;white-space:nowrap}
        #settingsMessage{display:none;margin-bottom:15px;padding:12px;background:#ecfdf5;color:#047857;border-radius:7px;font-size:13px}
        @media(max-width:600px){.settings-grid{grid-template-columns:1fr}.settings-section{padding:16px}.data-option{align-items:flex-start;flex-direction:column}}
      </style>

      <div class="settings-page">
        <div class="settings-heading">
          <h2>Settings</h2>
          <p>Manage your company, profile and application preferences.</p>
        </div>

        <div id="settingsMessage"></div>
        ${renderTabs()}
        ${renderActiveSection()}
      </div>
    `;

    content.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(button => {
      button.addEventListener('click', () => {
        activeTab = button.dataset.tab || 'Company';
        renderPage();
      });
    });

    document.getElementById('companyForm')?.addEventListener('submit', event => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      const data = new FormData(form);

      settings.companyName = String(data.get('companyName') || '');
      settings.companyEmail = String(data.get('companyEmail') || '');
      settings.companyPhone = String(data.get('companyPhone') || '');
      settings.companyAddress = String(data.get('companyAddress') || '');

      saveSettings();
      showMessage('Company details saved successfully.');
    });

    document.getElementById('profileForm')?.addEventListener('submit', event => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      const data = new FormData(form);

      settings.userName = String(data.get('userName') || '');
      settings.userEmail = String(data.get('userEmail') || '');
      settings.userPhone = String(data.get('userPhone') || '');

      saveSettings();
      showMessage('Profile saved successfully.');
    });

    document.getElementById('callingForm')?.addEventListener('submit', event => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      const data = new FormData(form);

      settings.countryCode = String(data.get('countryCode') || '+91');
      settings.callAlert = Math.max(0, Number(data.get('callAlert')) || 0);

      saveSettings();
      showMessage('Calling settings saved successfully.');
    });

    document.getElementById('notificationForm')?.addEventListener('submit', event => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;

      settings.callNotifications =
        (form.elements.namedItem('callNotifications') as HTMLInputElement).checked;
      settings.leadNotifications =
        (form.elements.namedItem('leadNotifications') as HTMLInputElement).checked;
      settings.taskNotifications =
        (form.elements.namedItem('taskNotifications') as HTMLInputElement).checked;
      settings.emailNotifications =
        (form.elements.namedItem('emailNotifications') as HTMLInputElement).checked;

      saveSettings();
      showMessage('Notification preferences saved successfully.');
    });

    document.getElementById('exportData')?.addEventListener('click', () => {
      const exportKeys = [
        'dialorSettings',
        'customers',
        'contacts',
        'leads',
        'callHistory',
        'teamMembers',
        'tasks',
        'sales',
        'proposals',
        'supportTickets',
        'automations',
        'aiStudioHistory'
      ];

      const exportObject: Record<string, unknown> = {};

      exportKeys.forEach(key => {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            exportObject[key] = JSON.parse(raw);
          } catch {
            exportObject[key] = raw;
          }
        }
      });

      const blob = new Blob(
        [JSON.stringify(exportObject, null, 2)],
        { type: 'application/json' }
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'dialor-calling-backup.json';
      link.click();
      URL.revokeObjectURL(url);

      showMessage('Data export started.');
    });
  };

  renderPage();
}
