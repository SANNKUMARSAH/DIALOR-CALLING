import { CALL_HISTORY_KEY, refreshCallHistory, type CallRecord } from './calling';
import { getData } from '../services/storage';

const dateOptions = { timeZone: 'Asia/Kolkata' } as const;

const dayKey = new Intl.DateTimeFormat('en-CA', {
  ...dateOptions,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const shortDay = new Intl.DateTimeFormat('en-IN', {
  ...dateOptions,
  weekday: 'short'
});

const displayDate = new Intl.DateTimeFormat('en-IN', {
  ...dateOptions,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric'
});

const displayTime = new Intl.DateTimeFormat('en-IN', {
  ...dateOptions,
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit'
});
function cleanCustomerName(value: string): string {
  const name = value.trim();
  const match = name.match(
    /^[\[【]\s*entity-[\s\S]*?canonical_name\s*=\s*(.+?)\s*[\]】]$/iu
  );

  return match?.[1].trim() || name;
}
function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  };

  return value.replace(/[&<>"']/g, char => entities[char]);
}

function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function renderDashboard(refresh = true): void {
  const content = document.getElementById('content');
  if (!content) return;

  const now = new Date();
  const today = dayKey.format(now);

  const history = getData<CallRecord>(CALL_HISTORY_KEY)
    .map(record => ({
      ...record,
      date: new Date(record.createdAt),
      disposition: record.disposition || record.status || 'Unknown'
    }))
    .filter(record => Number.isFinite(record.date.getTime()))
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  const todayCalls = history.filter(record => dayKey.format(record.date) === today);
  const timedCalls = todayCalls.filter(record =>
    Number.isFinite(record.duration) && record.duration > 0
  );

  const averageDuration = timedCalls.length
    ? formatDuration(
        timedCalls.reduce((sum, record) => sum + record.duration, 0) / timedCalls.length
      )
    : '—';

  const dailyCounts = new Map<string, number>();
  for (const record of history) {
    const day = dayKey.format(record.date);
    dailyCounts.set(day, (dailyCounts.get(day) ?? 0) + 1);
  }

  const weekdayCounts = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getTime() - (6 - index) * 86_400_000);
    return { label: shortDay.format(date), count: dailyCounts.get(dayKey.format(date)) ?? 0 };
  });

  const maxCount = Math.max(1, ...weekdayCounts.map(day => day.count));
  const weeklyChart = weekdayCounts.map(({ label, count }, index) => {
    const x = 42 + index * 75;
    const height = (count / maxCount) * 105;
    const y = 135 - height;

    return `
      <rect x="${x - 15}" y="${y}" width="30" height="${height}" rx="4" fill="#0b5ed7" />
      <text x="${x}" y="${y - 7}" fill="currentColor" text-anchor="middle">${count}</text>
      <text x="${x}" y="158" fill="currentColor" text-anchor="middle">${label}</text>
    `;
  }).join('');

  const noAnswer = todayCalls.filter(record => record.disposition === 'No Answer').length;
  const busy = todayCalls.filter(record => record.disposition === 'Busy').length;
  const wrongNumber = todayCalls.filter(record => record.disposition === 'Wrong Number').length;

  const stats = [
    { icon: '📞', label: "Today's Calls Logged", value: todayCalls.length, sub: 'Saved today' },
    { icon: '📋', label: 'Total Calls Logged', value: history.length, sub: 'Browser history and synced calls' },
    { icon: '🕒', label: 'Avg Timer Duration', value: averageDuration, sub: 'Timed records saved today' },
    { icon: '✨', label: 'AI Insights', value: '—', sub: 'AI summaries unavailable' }
  ];

  const cards = stats.map(stat => `
    <div class="stat-card">
      <div class="stat-top">
        <span class="stat-icon">${stat.icon}</span>
        <span class="stat-label">${stat.label}</span>
      </div>
      <b class="stat-value">${stat.value}</b>
      <span class="stat-sub">${stat.sub}</span>
    </div>
  `).join('');

  const recentRows = history.slice(0, 8).map(record => `
    <tr class="call-row">
      <td>
        <div class="call-name">
          <div>
<b>${escapeHtml(cleanCustomerName(record.customer || '') || 'Unknown customer')}</b>            <small>${escapeHtml(record.phone || '—')}</small>
          </div>
        </div>
      </td>
      <td>${displayTime.format(record.date)}</td>
      <td>${record.duration > 0 ? formatDuration(record.duration) : '—'}</td>
      <td>${escapeHtml(record.disposition)}</td>
    </tr>
  `).join('');

  content.innerHTML = `
    <div class="dash-head">
      <h2>Dashboard</h2>
      <p class="muted">${displayDate.format(now)} · India time</p>
    </div>

    <div class="stat-grid">${cards}</div>

    <div class="dash-grid">
      <div class="dash-left">
        <div class="chart-card">
          <div class="chart-head"><h3>Calls Logged · Last 7 Days</h3></div>
          <svg width="100%" viewBox="0 0 535 170"
               role="img" aria-label="Daily call records for the last seven days">
            ${weeklyChart}
          </svg>
        </div>

        <div class="table-card">
          <div class="table-head"><h3>Recent Calls</h3></div>
          <table class="table">
            <thead>
              <tr><th>Contact</th><th>Logged At</th><th>Timer</th><th>Disposition</th></tr>
            </thead>
            <tbody>
              ${recentRows || '<tr><td colspan="4">No calls logged yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="dash-right">
        <div class="activity-card">
          <h3>Today's Dispositions</h3>
          <ul class="activity-list">
            <li>No Answer: ${noAnswer}</li>
            <li>Busy: ${busy}</li>
            <li>Wrong Number: ${wrongNumber}</li>
          </ul>
        </div>
        <div class="ai-card">
          <h3>AI Call Summary</h3>
          <p class="muted">AI summaries unavailable.</p>
        </div>
      </div>
    </div>
  `;
  if (refresh) {
    const view = content.firstElementChild;
    void refreshCallHistory().then(() => {
      if (view?.isConnected) renderDashboard(false);
    }).catch(() => {
      if (view?.isConnected) {
        const notice = document.createElement('p');
        notice.className = 'muted';
        notice.textContent = 'Call sync unavailable. Showing saved history.';
        view.appendChild(notice);
      }
    });
  }

}