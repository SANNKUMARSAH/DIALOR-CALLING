// Demo data for the Dashboard module - FINAL
export const dashboardData = {
  // Statistics cards (label: value) - TERA PURANA DATA + NAYA DATA (dono chalega)
  stats: {
    'Total Calls': 124,
    'Connected Calls': 98,
    'Missed Calls': 15,
    'Failed Calls': 11,
    'Total Leads': 37,
    'Total Customers': 24,
    'Total Sales': 58,
    'Total Revenue': '$12,340',
    // Naya - Top 4 cards ke liye (image jaisa)
    todaysCalls: 42,
    connected: 28,
    avgDuration: '4:12',
    aiInsights: 15,
  },

  // Recent call log (mock data)
  recentCalls: [
    { number: '+1 555-1234', name: 'Alice', time: '2026-11-14 09:12', duration: '00:45', status: 'Connected' },
    { number: '+1 555-5678', name: 'Bob', time: '2026-11-14 08:45', duration: '00:00', status: 'Missed' },
    { number: '+1 555-9012', name: 'Carol', time: '2026-11-13 17:30', duration: '03:12', status: 'Connected' },
  ],

  // Recent activity feed (strings)
  recentActivities: [
    'New lead added: John Doe',
    'Customer created: Acme Corp',
    'Call completed with +1 555-1234',
    'Follow-up scheduled for lead #12',
  ],

  // Weekly calling activity (total and connected per day, 7 days)
  weeklyActivity: [
    { day: 'Mon', total: 20, connected: 15 },
    { day: 'Tue', total: 22, connected: 18 },
    { day: 'Wed', total: 18, connected: 14 },
    { day: 'Thu', total: 25, connected: 20 },
    { day: 'Fri', total: 30, connected: 25 },
    { day: 'Sat', total: 12, connected: 8 },
    { day: 'Sun', total: 7, connected: 5 },
  ],
};
