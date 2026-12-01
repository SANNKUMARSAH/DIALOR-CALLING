// Call History component
export function renderCallHistory() {
  const content = document.getElementById('content')!;
  content.innerHTML = `
    <h2>Call History</h2>
    <table class=\"table\">
      <thead><tr><th>Number</th><th>Name</th><th>Date & Time</th><th>Duration</th><th>Status</th><th>Agent</th></tr></thead>
      <tbody>
        <tr><td>+1 555‑1234</td><td>Alice</td><td>2026‑11‑14 09:12</td><td>00:45</td><td>Connected</td><td>Agent 1</td></tr>
        <tr><td>+1 555‑5678</td><td>Bob</td><td>2026‑11‑14 08:45</td><td>00:00</td><td>Missed</td><td>-</td></tr>
      </tbody>
    </table>
  `;
}
