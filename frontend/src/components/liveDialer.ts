import type { Device, Call } from '@twilio/voice-sdk';

type LeadOption = { id: string; name: string; phone: string };
const escape = (text: string) => text.replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 5) return phone || '+91 ••••• 43210';
  return `+91 ••••• ${digits.slice(-5)}`;
}

export function mountLiveDialer(
  panel: HTMLElement, token: string | null, leads?: LeadOption[]
): void {
  panel.classList.add('dialor-voice');
  const list = leads ?? [];
  const first = list[0];

  // form nahi, div hai — isliye page reload / gayab hone wala bug nahi aayega
  // MutationObserver bhi hata diya hai — wahi har click pe Dialer ko reset kar raha tha
  panel.innerHTML = `
    <div class="dialor-voice-head">📞 &nbsp; Live Dialer</div>
    <div class="dialor-voice-body">
      <label>Assigned lead</label>
      <select name="leadId" ${list.length ? '' : 'disabled'}>
        ${list.length
          ? list.map(lead => `<option value="${escape(lead.id)}">${escape(lead.name)}</option>`).join('')
          : '<option value="">No lead assigned</option>'}
      </select>
      <div class="dialor-voice-number">📞 &nbsp; <span data-phone>${escape(maskPhone(first?.phone || ''))}</span></div>
      <div class="dialor-voice-ready"><span role="status" data-dial-status class="dialor-voice-status-ready">● Ready to dial</span></div>
      <button type="button" class="btn-primary dialor-voice-start" data-start ${list.length === 0 ? 'disabled' : ''}>📞 &nbsp; Start call</button>
      <div class="dialor-voice-row">
        <button type="button" data-mute disabled>🎙️ &nbsp; Mute</button>
        <button type="button" data-hangup disabled>📞 &nbsp; Hang up</button>
      </div>
    </div>`;

  const select = panel.querySelector<HTMLSelectElement>('select[name="leadId"]')!;
  const phoneEl = panel.querySelector<HTMLElement>('[data-phone]')!;
  const start = panel.querySelector<HTMLButtonElement>('[data-start]')!;
  const hangup = panel.querySelector<HTMLButtonElement>('[data-hangup]')!;
  const mute = panel.querySelector<HTMLButtonElement>('[data-mute]')!;
  const status = panel.querySelector<HTMLElement>('[data-dial-status]')!;
  let device: Device | undefined;
  let call: Call | undefined;
  let attempt = 0;

  const setStatus = (text: string, onCall: boolean) => {
    status.textContent = text;
    status.className = onCall ? 'dialor-voice-status-on' : 'dialor-voice-status-ready';
  };

  const reset = (message: string) => {
    attempt++;
    delete panel.dataset.callActive;
    call = undefined;
    const currentDevice = device;
    device = undefined;
    currentDevice?.destroy();
    start.disabled = false;
    hangup.disabled = true;
    mute.disabled = true;
    mute.textContent = '🎙️  Mute';
    mute.setAttribute('aria-pressed', 'false');
    setStatus(message, false);
  };

  select.addEventListener('change', (e: Event) => {
    e.stopPropagation();
    const lead = list.find(l => l.id === select.value);
    phoneEl.textContent = maskPhone(lead?.phone || '');
  });

  hangup.addEventListener('click', (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    reset('Call ended.');
  });

  mute.addEventListener('click', (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!call) return;
    const muted = !call.isMuted();
    call.mute(muted);
    mute.textContent = muted ? '🎙️  Unmute' : '🎙️  Mute';
    mute.setAttribute('aria-pressed', String(muted));
  });

  start.addEventListener('click', async (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (start.disabled) return;
    if (!token) { setStatus('Sign in again to make a call.', false); return; }
    const currentAttempt = ++attempt;
    start.disabled = true;
    panel.dataset.callActive = 'true';
    hangup.disabled = false;
    setStatus('● Connecting…', true);
    try {
      const base = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const response = await fetch(`${base.replace(/\/$/, '')}/api/voice/session`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: select.value })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Cannot start call.');
      const { Device: VoiceDevice } = await import('@twilio/voice-sdk');
      if (attempt !== currentAttempt) return;
      device = new VoiceDevice(result.data.token);
      device.on('error', error => { if (attempt === currentAttempt) reset(error.message); });
      const active = await device.connect({ params: { Intent: result.data.intent } });
      if (attempt !== currentAttempt) { active.disconnect(); return; }
      call = active;
      active.on('accept', () => {
        if (attempt !== currentAttempt) return;
        setStatus('● Call audio connected.', true);
        mute.disabled = false;
      });
      for (const eventName of ['disconnect', 'cancel', 'reject'] as const) {
        active.on(eventName, () => {
          if (attempt === currentAttempt) reset('Call ended. Refresh history for the provider result.');
        });
      }
      active.on('error', error => { if (attempt === currentAttempt) reset(error.message); });
    } catch (error) {
      if (attempt === currentAttempt) reset(error instanceof Error ? error.message : 'Call failed.');
    }
  });
}