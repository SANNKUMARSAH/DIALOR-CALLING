import { getData, deleteItem, updateItem } from '../services/storage';
import { CALL_HISTORY_KEY, refreshCallHistory, type CallRecord } from './calling';

type CalendarView = 'month' | 'week' | 'day';

let currentDate = new Date();
let currentView: CalendarView = 'month';

interface CalendarEvent {
  id: string;
  title: string;
  clientName: string;
  companyName?: string;
  date: string; // YYYY-MM-DD
  time: string;
  type: string;
  disposition?: string;
  phone?: string;
  service?: string;
  remarks?: string;
  assignedTo?: string;
  source?: string;
  callId?: string;
  notes?: string;
}

const CALENDAR_KEY = 'dialorFollowups';

function formatDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

function getWeekStart(date: Date): Date {
  const result = new Date(date);
  const day = result.getDay();
  result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));
  result.setHours(0, 0, 0, 0);
  return result;
}

function isToday(date: Date): boolean {
  const today = new Date();
  return (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  );
}

// ---- CALENDAR + CALLING CONNECTION ----
function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getCalendarEvents(): CalendarEvent[] {
  const existingEvents = getData<any>(CALENDAR_KEY).map((e: any) => ({
    id: e.id,
    title: e.title || `${e.type || 'Call'} - ${e.clientName || ''}`,
    clientName: e.clientName || '',
    companyName: e.companyName || '',
    date: e.date || e.followUpDate || '',
    time: e.time || e.followUpTime || '10:00',
    type: e.type || e.followUpType || 'Call',
    disposition: e.disposition || '',
    phone: e.phone || '',
    service: e.service || '',
    remarks: e.remarks || '',
    assignedTo: e.assignedTo || 'Sanni Kumar',
    source: e.source || 'manual'
  })).filter(e => e.date);

  const calls = getData<CallRecord>(CALL_HISTORY_KEY);
  const callIds = new Set(calls.map(call => call.id));
  const callingEvents = calls.flatMap((call): CalendarEvent[] => {
    const followUp = call.followUp;
    if (!followUp?.followUpDate || call.followUpHiddenFromCalendar) return [];

    const clientName = followUp.clientName || call.customer;
    const type = followUp.followUpType || 'Call';
    return [{
      id: call.id,
      callId: call.id,
      title: `${type} - ${clientName}`,
      clientName,
      date: followUp.followUpDate,
      time: followUp.followUpTime || '10:00',
      type,
      disposition: call.disposition || call.status,
      phone: call.phone,
      notes: call.notes,
      remarks: followUp.remarks,
      assignedTo: followUp.assignedTo,
      source: 'calling'
    }];
  });

  return [
    ...existingEvents.filter(event => event.source !== 'calling' || !callIds.has(event.id)),
    ...callingEvents
  ];
}

function escapeHTML(v: string): string {
  return String(v || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c] || c);
}

function eventChip(e: CalendarEvent): string {
  return `<div class="dialor-cal-event ${e.source === 'calling' ? 'calling' : ''}" title="${escapeHTML(e.title)}">🕒 ${escapeHTML(e.time)} ${escapeHTML(e.title)}</div>`;
}

function eventsForDate(date: Date): CalendarEvent[] {
  const key = dateKey(date);
  return getCalendarEvents().filter(e => e.date === key).sort((a, b) => a.time.localeCompare(b.time));
}
// ---- CONNECTION END ----

function renderMonthView(): string {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startDate = getWeekStart(firstDay);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  let html = `
    <div class="dialor-calendar-grid">
      ${days.map(day => `<div class="dialor-calendar-weekday">${day}</div>`).join('')}
  `;

  for (let i = 0; i < 42; i++) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + i);
    const isCurrentMonth = date.getMonth() === month;
    const dayEvents = eventsForDate(date);

    html += `
      <div class="dialor-calendar-day
        ${!isCurrentMonth ? 'outside-month' : ''}
        ${isToday(date) ? 'today' : ''}"
        data-date="${date.toISOString()}">
        <span class="dialor-day-number">${date.getDate()}</span>
        ${dayEvents.slice(0, 2).map(eventChip).join('')}
        ${dayEvents.length > 2 ? `<div class="dialor-cal-more">+${dayEvents.length - 2} more</div>` : ''}
      </div>
    `;
  }

  html += '</div>';
  return html;
}

function renderWeekView(): string {
  const startDate = getWeekStart(currentDate);
  let html = `<div class="dialor-week-view">`;

  for (let i = 0; i < 7; i++) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + i);
    const dayEvents = eventsForDate(date);

    html += `
      <div class="dialor-week-column ${isToday(date) ? 'today' : ''}" data-date="${date.toISOString()}">
        <div class="dialor-week-heading">
          <strong>${date.toLocaleDateString('en-IN', { weekday: 'short' })}</strong>
          <span>${date.getDate()}</span>
        </div>
        ${dayEvents.length ? dayEvents.map(eventChip).join('') : `<p class="dialor-empty">No events</p>`}
      </div>
    `;
  }

  html += '</div>';
  return html;
}

function renderDayView(): string {
  const dayEvents = eventsForDate(currentDate);
  return `
    <div class="dialor-day-view">
      <h3>${formatDisplayDate(currentDate)}</h3>
      ${dayEvents.length ? dayEvents.map(e => `
        <div class="dialor-day-event">
          <strong>${escapeHTML(e.title)}</strong><br>
          <span>🕒 ${escapeHTML(e.time)} • ${escapeHTML(e.type)} ${e.source === 'calling' ? '• 📞 Calling se' : '• Manual'}</span><br>
          ${e.clientName ? `Client: ${escapeHTML(e.clientName)}<br>` : ''}
          ${e.phone ? `Phone: ${escapeHTML(e.phone)}<br>` : ''}
          ${e.disposition ? `<span class="dialor-cal-badge">${escapeHTML(e.disposition)}</span> ` : ''}
          ${e.assignedTo ? `<span>Assigned: ${escapeHTML(e.assignedTo)}</span>` : ''}
          ${e.notes ? `<div>Notes: ${escapeHTML(e.notes)}</div>` : ''}
          ${e.remarks ? `<div>Remarks: ${escapeHTML(e.remarks)}</div>` : ''}
          <div style="margin-top:8px;">
            ${e.callId
              ? `<button type="button" data-hide-follow-up="${escapeHTML(e.callId)}">Remove from Calendar</button>`
              : `<button type="button" data-del-event="${escapeHTML(e.id)}">Delete</button>`}
          </div>
        </div>
      `).join('') : `<p class="dialor-empty">No events scheduled for this day.</p>`}
    </div>
  `;
}

function renderCalendarStyles(): void {
  if (document.getElementById('dialor-calendar-styles')) return;
  const style = document.createElement('style');
  style.id = 'dialor-calendar-styles';
  style.textContent = `
    .dialor-calendar-page { display: flex; flex-direction: column; gap: 20px; }
    .dialor-calendar-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .dialor-calendar-panel { padding: 18px; border: 1px solid var(--border-color, #e5e7eb); border-radius: 12px; background: var(--card-bg, #fff); }
    .dialor-calendar-toolbar, .dialor-calendar-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .dialor-calendar-toolbar { justify-content: space-between; margin-bottom: 18px; }
    .dialor-calendar-toolbar button { padding: 9px 13px; border: 1px solid var(--border-color, #ddd); border-radius: 8px; background: var(--card-bg, #fff); color: inherit; cursor: pointer; }
    .dialor-calendar-toolbar button.active { background: #2563eb; color: white; border-color: #2563eb; }
    .dialor-calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border-top: 1px solid var(--border-color, #ddd); border-left: 1px solid var(--border-color, #ddd); }
    .dialor-calendar-weekday, .dialor-calendar-day { min-width: 0; padding: 9px; border-right: 1px solid var(--border-color, #ddd); border-bottom: 1px solid var(--border-color, #ddd); }
    .dialor-calendar-weekday { text-align: center; font-weight: 600; font-size: 12px; }
    .dialor-calendar-day { min-height: 105px; cursor: pointer; }
    .dialor-calendar-day.today { background: rgba(37, 99, 235, .08); }
    .dialor-calendar-day.outside-month { opacity: .4; }
    .dialor-day-number { font-weight: 600; font-size: 13px; }
    .dialor-week-view { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
    .dialor-week-column { min-width: 0; border: 1px solid var(--border-color, #ddd); border-radius: 8px; padding: 9px; }
    .dialor-week-column.today { background: rgba(37, 99, 235, .08); border-color: #2563eb; }
    .dialor-week-heading { display: flex; justify-content: space-between; gap: 5px; margin-bottom: 12px; }
    .dialor-empty { color: var(--text-secondary, #64748b); font-size: 13px; }
    .dialor-day-view { display: grid; gap: 12px; }
    .dialor-cal-event { font-size: 11px; padding: 3px 6px; border-radius: 6px; margin-top: 4px; background: #ede9fe; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .dialor-cal-event.calling { background: #dbeafe; }
    .dialor-cal-more { font-size: 11px; color: #64748b; margin-top: 4px; }
    .dialor-cal-badge { font-size: 11px; padding: 3px 8px; border-radius: 20px; background: #fef3c7; }
    .dialor-day-event { padding: 12px; border: 1px solid #eef2ff; border-radius: 10px; font-size: 13px; }
    .dialor-day-event button { padding: 7px 12px; border: 1px solid #ddd; border-radius: 8px; background: #fff; cursor: pointer; }
    @media(max-width: 800px) { .dialor-week-view { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media(max-width: 520px) { .dialor-calendar-day { min-height: 65px; padding: 4px; } .dialor-week-view { grid-template-columns: 1fr; } }
  `;
  document.head.appendChild(style);
}

export function renderCalendar(refresh = true): void {
  const content = document.getElementById('content');
  if (!content) return;

  renderCalendarStyles();

  const allEvents = getCalendarEvents();
  const callingCount = allEvents.filter(e => e.source === 'calling').length;

  const title = currentView === 'month'
    ? currentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : currentView === 'week'
      ? `Week of ${formatDisplayDate(getWeekStart(currentDate))}`
      : formatDisplayDate(currentDate);

  const viewContent = currentView === 'month'
    ? renderMonthView()
    : currentView === 'week'
      ? renderWeekView()
      : renderDayView();

  content.innerHTML = `
    <div class="dialor-calendar-page">
      <div class="dialor-calendar-top">
        <div>
          <h2>Calendar</h2>
          <p>View your schedule by month, week or day. Total: ${allEvents.length} • Calling se: ${callingCount}</p>
        </div>
      </div>

      <div class="dialor-calendar-panel">
        <div class="dialor-calendar-toolbar">
          <div class="dialor-calendar-actions">
            <button type="button" data-calendar-action="previous">←</button>
            <button type="button" data-calendar-action="today">Today</button>
            <button type="button" data-calendar-action="next">→</button>
            <strong>${title}</strong>
          </div>
          <div class="dialor-calendar-actions">
            <button type="button" data-view="month" class="${currentView === 'month' ? 'active' : ''}">Month</button>
            <button type="button" data-view="week" class="${currentView === 'week' ? 'active' : ''}">Week</button>
            <button type="button" data-view="day" class="${currentView === 'day' ? 'active' : ''}">Day</button>
          </div>
        </div>
        ${viewContent}
      </div>
    </div>
  `;

  content.querySelectorAll<HTMLButtonElement>('[data-calendar-action]').forEach(button => {
    button.addEventListener('click', () => {
      const action = button.dataset.calendarAction;
      if (action === 'today') {
        currentDate = new Date();
      } else if (action === 'previous') {
        if (currentView === 'month') currentDate.setMonth(currentDate.getMonth() - 1);
        else if (currentView === 'week') currentDate.setDate(currentDate.getDate() - 7);
        else currentDate.setDate(currentDate.getDate() - 1);
      } else if (action === 'next') {
        if (currentView === 'month') currentDate.setMonth(currentDate.getMonth() + 1);
        else if (currentView === 'week') currentDate.setDate(currentDate.getDate() + 7);
        else currentDate.setDate(currentDate.getDate() + 1);
      }
      renderCalendar(false);
    });
  });

  content.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button => {
    button.addEventListener('click', () => {
      currentView = button.dataset.view as CalendarView;
      renderCalendar(false);
    });
  });

  content.querySelectorAll<HTMLElement>('[data-date]').forEach(day => {
    day.addEventListener('click', () => {
      const date = day.dataset.date;
      if (!date) return;
      currentDate = new Date(date);
      currentView = 'day';
      renderCalendar(false);
    });
  });

  content.querySelectorAll<HTMLButtonElement>('[data-hide-follow-up]').forEach(button => {
    button.addEventListener('click', () => {
      if (!confirm('Remove this follow-up from the Calendar?')) return;
      const call = getData<CallRecord>(CALL_HISTORY_KEY)
        .find(item => item.id === button.dataset.hideFollowUp);
      if (!call) return;
      updateItem(CALL_HISTORY_KEY, { ...call, followUpHiddenFromCalendar: true });
      renderCalendar(false);
    });
  });

  content.querySelectorAll<HTMLButtonElement>('[data-del-event]').forEach(button => {
    button.addEventListener('click', () => {
      if (!confirm('Delete this event?')) return;
      deleteItem(CALENDAR_KEY, button.dataset.delEvent || '');
      renderCalendar(false);
    });
  });
  if (refresh) {
    const view = content.firstElementChild;
    void refreshCallHistory().then(() => {
      if (view?.isConnected) renderCalendar(false);
    }).catch(() => {
      if (view?.isConnected) {
        const notice = document.createElement('p');
        notice.textContent = 'Call sync unavailable. Showing saved follow-ups.';
        content.prepend(notice);
      }
    });
  }

}



