import type { Call, Device } from '@twilio/voice-sdk';
import { fetchAdminApi } from './leads';
import { getData } from '../services/storage';
import { moduleRequest, rowText, storeRow, syncRows } from '../services/moduleApi';

interface CallFollowUp {
  followUpDate: string;
  followUpTime: string;
  followUpType: string;
  clientName: string;
  companyName: string;
  service: string;
  requirement: string;
  budget: string;
  remarks: string;
  assignedTo: string;
  nextAction: string;
}

export interface CallRecord {
  id: string;
  phone: string;
  customer: string;
  duration: number;
  status: string;
  disposition: string;
  notes: string;
  followUp: CallFollowUp | null;
  createdAt: string;
  followUpHiddenFromCalendar?: boolean;
}

export const CALL_HISTORY_KEY = 'callHistory';

export async function refreshCallHistory(): Promise<void> {
  const rows = await moduleRequest<Record<string, unknown>[]>('calls');
  const local = new Map(getData<CallRecord>(CALL_HISTORY_KEY).map(row => [row.id, row]));

  const records = rows.map((row): CallRecord => {
    const id = rowText(row, 'id');
    const previous = local.get(id);
    const disposition = rowText(row, 'disposition') || previous?.disposition || 'Unknown';

    return {
      id,
      phone: rowText(row, 'phone'),
      customer: rowText(row, 'customer_name') || previous?.customer || '',
      duration: Number(row.duration_seconds ?? 0),
      status: rowText(row, 'provider_status') || rowText(row, 'status') || disposition,
      disposition,
      notes: rowText(row, 'notes'),
      followUp: (row.follow_up as CallFollowUp | null) ?? previous?.followUp ?? null,
      createdAt: previous?.createdAt || rowText(row, 'called_at') || rowText(row, 'created_at'),
      followUpHiddenFromCalendar: previous?.followUpHiddenFromCalendar
    };
  });

  const remoteIds = new Set(records.map(record => record.id));
  syncRows(CALL_HISTORY_KEY, records, record => !remoteIds.has(record.id));
}

const DISPOSITIONS = [
  { label: 'Interested', icon: '👍' },
  { label: 'Not Interested', icon: '👎' },
  { label: 'Follow-up Required', icon: '📅' },
  { label: 'Demo Scheduled', icon: '▶' },
  { label: 'Meeting Scheduled', icon: '👥' },
  { label: 'Requirement Received', icon: '📋' },
  { label: 'Quotation Sent', icon: '✈' },
  { label: 'Negotiation', icon: '🤝' },
  { label: 'No Answer', icon: '📞' },
  { label: 'Busy', icon: '⏳' },
  { label: 'Wrong Number', icon: '🚫' },
  { label: 'Call Back Requested', icon: '↩' },
  { label: 'Converted', icon: '🏆' },
  { label: 'Lost', icon: '✕' }
];

const FOLLOW_UP_DISPOSITIONS = [
  'Follow-up Required',
  'Call Back Requested',
  'Demo Scheduled',
  'Meeting Scheduled'
];

const KEYPAD = [
  { d: '1', sub: '' }, { d: '2', sub: 'ABC' }, { d: '3', sub: 'DEF' },
  { d: '4', sub: 'GHI' }, { d: '5', sub: 'JKL' }, { d: '6', sub: 'MNO' },
  { d: '7', sub: 'PQRS' }, { d: '8', sub: 'TUV' }, { d: '9', sub: 'WXYZ' },
  { d: '*', sub: '' }, { d: '0', sub: '+' }, { d: '#', sub: '' }
];

export function renderCalling(): void {
  const content = document.getElementById('content');
  if (!content) return;

  let phone = '+91 ';
  let customer = '';
  let customerType = 'Lead';
  let notes = '';
  let seconds = 0;
  let interval: number | undefined;
  let isCalling = false;
  let device: Device | undefined;
  let activeCall: Call | undefined;
  let providerCallId: string | undefined;
  let connectedAt: number | undefined;
  let callAttempt = 0;
  let callStatus = 'Idle';
  let disposition = 'Interested';
  let showFollowUp = false;
  let activeTab: 'dialer' | 'history' = 'dialer';
  let viewingId: string | null = null;
  let savingRecord = false;
  let pendingRecord: CallRecord | undefined;

  const newFollowUp = (): CallFollowUp => ({
    followUpDate: '',
    followUpTime: '',
    followUpType: 'Call',
    clientName: '',
    companyName: '',
    service: '',
    requirement: '',
    budget: '',
    remarks: '',
    assignedTo: 'Sanni Kumar',
    nextAction: 'Make another follow-up call'
  });

  let followUp = newFollowUp();

  function escapeHTML(value: string): string {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    return value.replace(/[&<>"']/g, character => entities[character]);
  }

  function formatTime(value: number): string {
    const minutes = String(Math.floor(value / 60)).padStart(2, '0');
    const remaining = String(value % 60).padStart(2, '0');
    return `${minutes}:${remaining}`;
  }

  function getHistory(): CallRecord[] {
    return getData<CallRecord>(CALL_HISTORY_KEY).map(record => ({
      ...record,
      disposition: record.disposition || record.status || 'Interested',
      followUp: record.followUp || null
    }));
  }

  function needsFollowUp(): boolean {
    return FOLLOW_UP_DISPOSITIONS.includes(disposition);
  }

  function renderStyles(): void {
    if (document.getElementById('dialor-calling-styles')) return;

    const style = document.createElement('style');
    style.id = 'dialor-calling-styles';
    style.textContent = `
      .dialor-call-page { display: flex; flex-direction: column; gap: 16px; }
      .dialor-call-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
      .dialor-stat {
        display: flex; gap: 12px; align-items: center; padding: 16px;
        border: 1px solid #e5e7eb; border-radius: 12px; background: #fff;
      }
      .dialor-stat-icon {
        width: 44px; height: 44px; border-radius: 50%; display: grid;
        place-items: center; font-size: 20px;
      }
      .dialor-stat small { color: #64748b; }
      .dialor-stat strong { font-size: 22px; }
      .dialor-tabs { display: flex; gap: 8px; }
      .dialor-tabs button[aria-pressed="true"] { background: #1e40af; color: #fff; }
      .dialor-call-grid {
        display: grid; grid-template-columns: 1fr 1.35fr; gap: 16px; align-items: start;
      }
      .dialor-card {
        background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; overflow: hidden;
      }
      .dialor-card-head {
        padding: 14px 16px; color: #fff; display: flex; align-items: center;
        gap: 10px; font-weight: 700;
      }
      .dialor-card-head.blue { background: #1e40af; }
      .dialor-card-head.purple { background: #4c1d95; }
      .dialor-card-head.dark { background: #1e2a5a; }
      .dialor-card-body { padding: 16px; }
      .dialor-ready {
        font-size: 12px; background: #22c55e; color: #fff;
        padding: 4px 10px; border-radius: 20px;
      }
      .dialor-contact { display: flex; gap: 12px; align-items: center; }
      .dialor-avatar {
        width: 48px; height: 48px; border-radius: 50%; background: #3b82f6;
        color: #fff; display: grid; place-items: center; font-size: 20px;
      }
      .dialor-contact small { color: #64748b; }
      .dialor-lead {
        margin-left: auto; background: #3b82f6; color: #fff;
        border: 0; padding: 6px 12px; border-radius: 20px;
      }
      .dialor-dial-row { display: grid; grid-template-columns: 1fr 130px; gap: 14px; margin: 18px 0; }
      .dialor-keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
      .dialor-key {
        padding: 10px 4px; border: 0; border-radius: 12px; background: #eef2ff;
        cursor: pointer; text-align: center;
      }
      .dialor-key strong { display: block; font-size: 20px; }
      .dialor-key span { font-size: 10px; color: #64748b; }
      .dialor-timer {
        width: 120px; height: 120px; border-radius: 50%; border: 4px solid #e5e7eb;
        display: grid; place-content: center; text-align: center;
      }
      .dialor-timer strong { font-size: 22px; }
      .dialor-timer small { color: #166534; }
      .dialor-status {
        padding: 9px; border-radius: 8px; background: #dcfce7; color: #166534;
        text-align: center; font-size: 13px; margin: 12px 0;
      }
      .dialor-btn {
        width: 100%; padding: 12px; border: 0; border-radius: 10px;
        color: #fff; font-weight: 700; cursor: pointer; margin-bottom: 10px;
      }
      .dialor-btn.green { background: #16a34a; }
      .dialor-btn.red { background: #ef4444; }
      .dialor-btn:disabled { opacity: .5; }
      .dialor-input, .dialor-select, .dialor-textarea {
        width: 100%; box-sizing: border-box; padding: 10px;
        border: 1px solid #e5e7eb; border-radius: 8px; font: inherit; background: #fff;
      }
      .dialor-label {
        font-size: 13px; font-weight: 600; display: grid; gap: 6px; margin-bottom: 12px;
      }
      .dialor-disp-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
      .dialor-disp {
        padding: 10px 6px; border: 1px solid #e5e7eb; border-radius: 10px;
        background: #fff; cursor: pointer; font-size: 12px;
      }
      .dialor-disp.active { background: #2563eb; color: #fff; border-color: #2563eb; }
      .dialor-disp span { display: block; font-size: 18px; }
      .dialor-fu-head {
        display: flex; justify-content: space-between; align-items: center;
        background: #ede9fe; padding: 10px 12px; border-radius: 8px;
        cursor: pointer; margin: 14px 0 12px; font-weight: 600;
      }
      .dialor-fu-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; }
      .dialor-save {
        width: 100%; padding: 12px; border: 0; border-radius: 10px;
        background: #4f46e5; color: #fff; font-weight: 700; cursor: pointer; margin-top: 6px;
      }
      .dialor-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .dialor-table th { text-align: left; padding: 10px; border-bottom: 1px solid #e5e7eb; }
      .dialor-table td { padding: 10px; border-bottom: 1px solid #f1f5f9; }
      .dialor-badge { padding: 4px 10px; border-radius: 20px; font-size: 12px; background: #fef3c7; }
      .dialor-badge.green { background: #dcfce7; }
      .dialor-badge.grey { background: #f1f5f9; }
      .dialor-mini {
        padding: 6px 10px; border: 0; border-radius: 20px;
        background: #eef2ff; cursor: pointer; margin-right: 6px;
      }
      .dialor-view-box {
        padding: 12px; background: #f8fafc; border-radius: 10px;
        margin: 12px; font-size: 13px;
      }

      .dialor-fu-grid .dialor-label:has(
        #fuCompany, #fuService, #fuReq, #fuBudget, #fuRemarks, #fuAssigned
      ) {
        display: none;
      }

      @media (max-width: 900px) {
        .dialor-call-grid, .dialor-call-stats, .dialor-fu-grid { grid-template-columns: 1fr; }
        .dialor-disp-grid { grid-template-columns: repeat(3, 1fr); }
      }

      @media (min-width: 901px) {
        .dialor-call-page { gap: 10px; }
        .dialor-call-grid { gap: 12px; }
        .dialor-stat { padding: 9px 12px; }
        .dialor-stat-icon { width: 34px; height: 34px; }
        .dialor-card-head { padding: 9px 12px; }
        .dialor-card-body { padding: 10px 12px; }

        .dialor-label { gap: 3px; margin-bottom: 6px; }
        .dialor-input, .dialor-select, .dialor-textarea { padding: 6px 8px; }
        #callNotes { height: 54px; }

        .dialor-dial-row {
          grid-template-columns: minmax(0, 1fr) 84px;
          gap: 8px;
          margin: 8px 0;
          align-items: center;
        }
        .dialor-keypad { gap: 5px; }
        .dialor-key { padding: 4px; }
        .dialor-key strong { font-size: 17px; }
        .dialor-timer { width: 80px; height: 80px; }

        .dialor-status { padding: 5px; margin: 6px 0; }
        .dialor-btn { padding: 7px; margin-bottom: 5px; }
        .dialor-disp-grid { gap: 5px; }
        .dialor-disp { padding: 5px 3px; }
        .dialor-disp span { font-size: 15px; }
        .dialor-fu-head { padding: 6px 8px; margin: 8px 0 6px; }
        .dialor-save { padding: 8px; }
      }
    `;
    document.head.appendChild(style);
  }

  function renderPage(): void {
    renderStyles();
    const history = getHistory().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const timedRecords = history.filter(record => record.duration > 0).length;
    const totalDuration = history.reduce((sum, record) => sum + (record.duration || 0), 0);
    const viewing = history.find(record => record.id === viewingId);

    content!.innerHTML = `
      <div class="dialor-call-page">
        <div style="display:flex;justify-content:space-between;align-items:start;flex-wrap:wrap;gap:12px;">
          <div>
            <h2 style="margin:0;">Dialer</h2>
            <p style="color:#64748b;margin:6px 0 0;">Manage customer calls and maintain call records.</p>
          </div>
          <div class="dialor-call-stats" style="flex:1;max-width:720px;">
            <div class="dialor-stat">
              <span class="dialor-stat-icon" style="background:#dbeafe;">📞</span>
              <div><small>Total Calls</small><br><strong>${history.length}</strong></div>
            </div>
            <div class="dialor-stat">
              <span class="dialor-stat-icon" style="background:#dcfce7;">✅</span>
              <div><small>Timed Records</small><br><strong>${timedRecords}</strong></div>
            </div>
            <div class="dialor-stat">
              <span class="dialor-stat-icon" style="background:#e9d5ff;">🕒</span>
              <div><small>Call Duration</small><br><strong>${formatTime(totalDuration)}</strong></div>
            </div>
          </div>
        </div>

        <div class="dialor-tabs" role="group" aria-label="Dialer views">
          <button type="button" class="dialor-mini" data-dialor-tab="dialer"
            aria-controls="dialor-panel-dialer">Dialer</button>
          <button type="button" class="dialor-mini" data-dialor-tab="history"
            aria-controls="dialor-panel-history">Call History</button>
        </div>

        <section id="dialor-panel-dialer" aria-label="Dialer">
          <div class="dialor-call-grid">
            <div class="dialor-card">
              <div class="dialor-card-head blue">
                📞 Dialer <span class="dialor-ready">${isCalling ? 'Timing' : 'Ready'}</span>
              </div>
              <div class="dialor-card-body">
                <div class="dialor-contact">
                  <div class="dialor-avatar">👤</div>
                  <div>
                    <strong>${escapeHTML(customer)}</strong><br>
                    <small>📞 ${escapeHTML(phone)}</small>
                  </div>
                  <select id="customerType" class="dialor-lead" aria-label="Customer type">
                    <option>Lead</option><option>Customer</option><option>Prospect</option>
                  </select>
                </div>
                <label class="dialor-label" style="margin-top:14px;">Customer Name
                  <input id="callCustomer" class="dialor-input" value="${escapeHTML(customer)}">
                </label>
                <label class="dialor-label">Phone Number
                  <input id="phoneInput" type="tel" class="dialor-input" value="${escapeHTML(phone)}">
                </label>
                <div class="dialor-dial-row">
                  <div class="dialor-keypad">
                    ${KEYPAD.map(key => `
                      <button type="button" class="dialor-key" data-digit="${key.d}">
                        <strong>${key.d}</strong><span>${key.sub}</span>
                      </button>
                    `).join('')}
                  </div>
                  <div class="dialor-timer">
                    <strong id="callTimer">${formatTime(seconds)}</strong>
                    <small>${connectedAt !== undefined ? 'Connected' : isCalling ? 'Connecting…' : 'Ready to call'}</small>
                  </div>
                </div>
                <div class="dialor-status">● Status: ${escapeHTML(callStatus)}</div>
                <button type="button" class="dialor-btn green" id="dialBtn" ${isCalling || providerCallId || pendingRecord ? 'disabled' : ''}>
                  📞 Start Call
                </button>
                <button type="button" class="dialor-btn red" id="endBtn" ${!isCalling ? 'disabled' : ''}>
                  📞 End Call
                </button>
                <label class="dialor-label">✏️ Call Notes
                  <textarea id="callNotes" class="dialor-textarea" rows="3"
                    placeholder="Add call notes here...">${escapeHTML(notes)}</textarea>
                </label>
              </div>
            </div>

            <div class="dialor-card">
              <div class="dialor-card-head purple">✔ Call Disposition</div>
              <div class="dialor-card-body">
                <div class="dialor-disp-grid">
                  ${DISPOSITIONS.map(item => `
                    <button type="button"
                      class="dialor-disp ${disposition === item.label ? 'active' : ''}"
                      data-disp="${item.label}">
                      <span>${item.icon}</span>${item.label}
                    </button>
                  `).join('')}
                </div>
                <div class="dialor-fu-head" id="toggleFu">
                  📅 Follow-up Details <span>${showFollowUp ? '▲' : '▼'}</span>
                </div>
                ${showFollowUp ? `
                  <div class="dialor-fu-grid">
                    <label class="dialor-label">Follow-up Date
                      <input type="date" id="fuDate" class="dialor-input"
                        value="${escapeHTML(followUp.followUpDate)}">
                    </label>
                    <label class="dialor-label">Follow-up Time
                      <input type="time" id="fuTime" class="dialor-input"
                        value="${escapeHTML(followUp.followUpTime)}">
                    </label>
                    <label class="dialor-label">Follow-up Type
                      <select id="fuType" class="dialor-select">
                        <option>Call</option><option>WhatsApp</option><option>Email</option><option>Meeting</option>
                      </select>
                    </label>
                    <label class="dialor-label">Client Name
                      <input id="fuClient" class="dialor-input" value="${escapeHTML(followUp.clientName)}">
                    </label>
                    <label class="dialor-label">Company Name
                      <input id="fuCompany" class="dialor-input" value="${escapeHTML(followUp.companyName)}">
                    </label>
                    <label class="dialor-label">Interested Service
                      <input id="fuService" class="dialor-input" value="${escapeHTML(followUp.service)}">
                    </label>
                    <label class="dialor-label">Client Requirement
                      <input id="fuReq" class="dialor-input" value="${escapeHTML(followUp.requirement)}">
                    </label>
                    <label class="dialor-label">Budget
                      <input id="fuBudget" class="dialor-input" value="${escapeHTML(followUp.budget)}">
                    </label>
                    <label class="dialor-label">Remarks
                      <input id="fuRemarks" class="dialor-input" value="${escapeHTML(followUp.remarks)}">
                    </label>
                    <label class="dialor-label">Assigned Employee
                      <select id="fuAssigned" class="dialor-select">
                        <option>Sanni Kumar</option><option>Rahul Sharma</option><option>Priya Singh</option>
                      </select>
                    </label>
                    <label class="dialor-label">Next Action
                      <select id="fuNext" class="dialor-select">
                        <option>Make another follow-up call</option><option>Send quotation</option>
                        <option>Schedule demo</option><option>Schedule meeting</option>
                      </select>
                    </label>
                  </div>
                ` : ''}
                <button type="button" class="dialor-save" id="saveRecordBtn">💾 Save Call Record</button>
              </div>
            </div>
          </div>
        </section>

        <section id="dialor-panel-history" class="dialor-card" aria-label="Call History" hidden>
          <div class="dialor-card-head dark">🕒 Call History</div>
          ${viewing ? `
            <div class="dialor-view-box">
              <strong>Viewing: ${escapeHTML(viewing.customer || 'Unknown')}</strong><br>
              Phone: ${escapeHTML(viewing.phone)} · Disposition: ${escapeHTML(viewing.disposition)}<br>
              ${viewing.followUp
                ? `Follow-up: ${escapeHTML(viewing.followUp.followUpDate || '')}
                    ${escapeHTML(viewing.followUp.followUpTime || '')} ·
                    ${escapeHTML(viewing.followUp.service || '')}`
                : 'No follow-up'}
              <br>Notes: ${escapeHTML(viewing.notes || '-')}
            </div>
          ` : ''}
          <div style="overflow:auto;">
            <table class="dialor-table">
              <thead>
                <tr>
                  <th>Customer</th><th>Phone</th><th>Duration</th><th>Disposition</th>
                  <th>Follow-up Date</th><th>Date &amp; Time</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${history.length ? history.map(record => `
                  <tr>
                    <td>👤 ${escapeHTML(record.customer || 'Unknown')}</td>
                    <td>${escapeHTML(record.phone)}</td>
                    <td>${formatTime(record.duration)}</td>
                    <td>
                      <span class="dialor-badge ${record.disposition === 'Interested'
                        ? 'green'
                        : record.disposition === 'No Answer' ? 'grey' : ''}">
                        ${escapeHTML(record.disposition)}
                      </span>
                    </td>
                    <td>${record.followUp
                      ? `${escapeHTML(record.followUp.followUpDate || '')} ·
                         ${escapeHTML(record.followUp.followUpTime || '')}`
                      : '-'}</td>
                    <td>${new Date(record.createdAt).toLocaleString('en-IN')}</td>
                    <td>
                      <button type="button" class="dialor-mini" data-view="${escapeHTML(record.id)}">👁 View</button>
                      <button type="button" class="dialor-mini" data-call="${escapeHTML(record.id)}">📞 Call Back</button>
                    </td>
                  </tr>
                `).join('') : '<tr><td colspan="7">No call records yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    attachEvents();
  }

  function syncFollowUp(): void {
    if (!showFollowUp) return;

    const value = (id: string) =>
      content!.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)?.value || '';

    followUp = {
      followUpDate: value('fuDate'),
      followUpTime: value('fuTime'),
      followUpType: value('fuType') || 'Call',
      clientName: value('fuClient'),
      companyName: value('fuCompany'),
      service: value('fuService'),
      requirement: value('fuReq'),
      budget: value('fuBudget'),
      remarks: value('fuRemarks'),
      assignedTo: value('fuAssigned') || 'Sanni Kumar',
      nextAction: value('fuNext') || 'Make another follow-up call'
    };
  }

  function showTab(tab: 'dialer' | 'history'): void {
    activeTab = tab;

    for (const name of ['dialer', 'history'] as const) {
      const active = name === tab;
      const panel = content!.querySelector<HTMLElement>(`#dialor-panel-${name}`)!;
      const button = content!.querySelector<HTMLButtonElement>(`[data-dialor-tab="${name}"]`)!;

      panel.hidden = !active;
      panel.style.display = active ? '' : 'none';
      button.setAttribute('aria-pressed', String(active));
    }
  }

  function validPhone(): boolean {
    return /^[+\d][\d\s()-]{5,18}$/.test(phone.trim());
  }

  function attachEvents(): void {
    showTab(activeTab);

    content!.querySelectorAll<HTMLButtonElement>('[data-dialor-tab]').forEach(button => {
      button.addEventListener('click', () => {
        showTab(button.dataset.dialorTab === 'history' ? 'history' : 'dialer');
      });
    });

    const phoneInput = content!.querySelector<HTMLInputElement>('#phoneInput')!;
    const customerInput = content!.querySelector<HTMLInputElement>('#callCustomer')!;
    const notesInput = content!.querySelector<HTMLTextAreaElement>('#callNotes')!;
    const typeSelect = content!.querySelector<HTMLSelectElement>('#customerType')!;

    typeSelect.value = customerType;
    typeSelect.addEventListener('change', () => {
      customerType = typeSelect.value;
    });
    phoneInput.addEventListener('input', () => {
      phone = phoneInput.value;
    });
    customerInput.addEventListener('input', () => {
      if (!followUp.clientName || followUp.clientName === customer) {
        followUp.clientName = customerInput.value;
        const clientInput = content!.querySelector<HTMLInputElement>('#fuClient');
        if (clientInput) clientInput.value = customerInput.value;
      }
      customer = customerInput.value;
    });
    notesInput.addEventListener('input', () => {
      notes = notesInput.value;
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-digit]').forEach(button => {
      button.addEventListener('click', () => {
        phone += button.dataset.digit || '';
        phoneInput.value = phone;
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-disp]').forEach(button => {
      button.addEventListener('click', () => {
        syncFollowUp();
        disposition = button.dataset.disp || 'Interested';
        showFollowUp = needsFollowUp();
        renderPage();
      });
    });

    content!.querySelector('#toggleFu')?.addEventListener('click', () => {
      syncFollowUp();
      showFollowUp = !showFollowUp;
      renderPage();
    });

    for (const [id, value] of Object.entries({
      fuType: followUp.followUpType,
      fuAssigned: followUp.assignedTo,
      fuNext: followUp.nextAction
    })) {
      const select = content!.querySelector<HTMLSelectElement>(`#${id}`);
      if (select) select.value = value;
    }

    content!.querySelectorAll('.dialor-fu-grid input, .dialor-fu-grid select').forEach(field => {
      field.addEventListener('input', syncFollowUp);
      field.addEventListener('change', syncFollowUp);
    });
    content!.querySelector('#dialBtn')?.addEventListener('click', () => void startCall());
    content!.querySelector('#endBtn')?.addEventListener('click', () => finishCall('Call ended'));
    content!.querySelector('#saveRecordBtn')?.addEventListener('click', () => void saveRecord());

    content!.querySelectorAll<HTMLButtonElement>('[data-call]').forEach(button => {
      button.addEventListener('click', () => {
        const record = getHistory().find(item => item.id === button.dataset.call);
        if (!record) return;

        if (isCalling || savingRecord || pendingRecord || providerCallId) {
          alert('Finish and save the current call before using Call Back.');
          return;
        }

        syncFollowUp();
        customer = record.customer;
        phone = record.phone;
        followUp.clientName = record.customer;
        followUp.companyName = record.followUp?.companyName || '';
        viewingId = null;
        activeTab = 'dialer';
        renderPage();
        content!.querySelector<HTMLInputElement>('#phoneInput')?.focus();
      });
    });
  }

  function finishCall(message: string, render = true): void {
    callAttempt++;
    if (connectedAt !== undefined) seconds = Math.floor((Date.now() - connectedAt) / 1000);
    connectedAt = undefined;
    window.clearInterval(interval);
    interval = undefined;
    isCalling = false;
    const call = activeCall;
    const previousDevice = device;
    activeCall = undefined;
    device = undefined;
    call?.disconnect();
    previousDevice?.destroy();
    callStatus = message;
    if (render) renderPage();
  }

  async function startCall(): Promise<void> {
    if (isCalling || savingRecord || pendingRecord || providerCallId) return;
    const number = phone.trim().replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(number)) {
      alert('Enter the phone number with its country code, for example +91 followed by 10 digits.');
      return;
    }

    syncFollowUp();
    const attempt = ++callAttempt;
    isCalling = true;
    callStatus = 'Connecting…';
    seconds = 0;
    renderPage();
    try {
      const response = await fetchAdminApi('/browser-voice/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: number })
      });
      const result = await response?.json().catch(() => null);
      if (!response?.ok || !result?.data?.callId) {
        throw new Error(result?.message || 'Unable to start the call. Check the backend connection.');
      }
      const { Device: VoiceDevice } = await import('@twilio/voice-sdk');
      if (attempt !== callAttempt) return;
      const currentDevice = new VoiceDevice(result.data.token);
      device = currentDevice;
      currentDevice.on('error', error => {
        if (attempt === callAttempt) finishCall(error.message);
      });
      const call = await currentDevice.connect({ params: { Intent: result.data.intent } });
      if (attempt !== callAttempt) { call.disconnect(); return; }
      activeCall = call;
      providerCallId = result.data.callId;

      const connected = () => {
        if (attempt !== callAttempt || connectedAt !== undefined) return;
        connectedAt = Date.now();
        callStatus = 'Connected';
        renderPage();
        interval = window.setInterval(() => {
          seconds = Math.floor((Date.now() - connectedAt!) / 1000);
          const timer = document.getElementById('callTimer');
          if (timer) timer.textContent = formatTime(seconds);
        }, 250);
      };
      call.on('accept', connected);
      if (call.status() === 'open') connected();
      for (const event of ['disconnect', 'cancel', 'reject'] as const) {
        call.on(event, () => {
          if (attempt === callAttempt) finishCall('Call ended');
        });
      }
      call.on('error', error => {
        if (attempt === callAttempt) finishCall(error.message);
      });
    } catch (error) {
      if (attempt === callAttempt) finishCall(error instanceof Error ? error.message : 'Call failed.');
    }
  }

  async function saveRecord(): Promise<void> {
    if (savingRecord) return;
    if (isCalling) {
      alert('End the call before saving its disposition.');
      return;
    }

    if (!pendingRecord) {
      syncFollowUp();

      if (!customer.trim() || !validPhone()) {
        alert('Please enter a customer name and valid phone number.');
        return;
      }

      if (needsFollowUp() && (!followUp.followUpDate || !followUp.followUpTime)) {
        alert('Please enter Follow-up Date and Time.');
        return;
      }

      if (interval !== undefined) {
        window.clearInterval(interval);
        interval = undefined;
      }

      pendingRecord = {
        id: providerCallId ?? crypto.randomUUID(),
        phone: phone.trim(),
        customer: customer.trim(),
        duration: seconds,
        status: disposition,
        disposition,
        notes,
        followUp: needsFollowUp() ? {
          ...followUp,
          clientName: followUp.clientName || customer
        } : null,
        createdAt: new Date().toISOString()
      };
    }

    const record = pendingRecord;
    const view = content!.firstElementChild;
    savingRecord = true;

    try {
      const body = { ...record, durationSeconds: record.duration };
      if (providerCallId) await moduleRequest('calls', 'PATCH', body, record.id);
      else await moduleRequest('calls', 'POST', body);
      storeRow(CALL_HISTORY_KEY, record, record.id);
      pendingRecord = undefined;
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Call log save failed.');
      return;
    } finally {
      savingRecord = false;
    }

    isCalling = false;
    providerCallId = undefined;
    callStatus = 'Call record saved';
    seconds = 0;
    phone = '+91 ';
    customer = '';
    notes = '';
    disposition = 'Interested';
    followUp = newFollowUp();

    if (view?.isConnected) renderPage();
  }

  content.innerHTML = '<p>Loading call history…</p>';
  const loadingView = content.firstElementChild;
  const observer = new MutationObserver(() => {
    if (content.querySelector('.dialor-call-page') || loadingView?.isConnected) return;
    observer.disconnect();
    finishCall('Dialer closed', false);
  });
  observer.observe(content, { childList: true });

  void refreshCallHistory().catch(error => {
    if (loadingView?.isConnected) {
      alert(error instanceof Error ? error.message : 'Call history could not load.');
    }
  }).finally(() => {
    if (loadingView?.isConnected) renderPage();
  });
}