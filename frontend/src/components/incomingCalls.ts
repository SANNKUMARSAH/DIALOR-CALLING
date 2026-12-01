import type { Call, Device } from '@twilio/voice-sdk';
import { apiBase } from '../services/apiBase';

export function mountIncomingCalls(root: HTMLElement, sessionToken: string): void {
  const panel = document.createElement('section');
  panel.className = 'incoming-calls';
  panel.setAttribute('aria-label', 'Incoming calls');
  panel.innerHTML = `
    <button type="button" data-enable>Enable incoming calls</button>
    <button type="button" data-answer hidden>Answer</button>
    <button type="button" data-decline hidden>Decline</button>
    <span role="status"></span>`;
  root.append(panel);

  const enable = panel.querySelector<HTMLButtonElement>('[data-enable]')!;
  const answer = panel.querySelector<HTMLButtonElement>('[data-answer]')!;
  const decline = panel.querySelector<HTMLButtonElement>('[data-decline]')!;
  const status = panel.querySelector<HTMLElement>('[role="status"]')!;
  let device: Device | undefined;
  let currentCall: Call | undefined;

  async function getToken(): Promise<string> {
    const response = await fetch(`${apiBase}/api/browser-voice/incoming/token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    const result = await response.json();
    if (!response.ok || !result.data?.token) throw new Error(result.message || 'Incoming calls are unavailable.');
    return result.data.token;
  }

  function resetCall(call: Call): void {
    if (currentCall !== call) return;
    currentCall = undefined;
    answer.hidden = true;
    decline.hidden = true;
    status.textContent = 'Available for incoming calls';
  }

  enable.addEventListener('click', async () => {
    if (device) {
      const previous = device;
      device = undefined;
      if (currentCall) resetCall(currentCall);
      previous.destroy();
      enable.textContent = 'Enable incoming calls';
      status.textContent = 'Incoming calls disabled';
      return;
    }

    enable.disabled = true;
    try {
      const token = await getToken();
      const { Device: VoiceDevice } = await import('@twilio/voice-sdk');
      if (!panel.isConnected) return;
      const receiver = new VoiceDevice(token);
      device = receiver;
      receiver.on('incoming', call => {
        if (currentCall) { call.ignore(); return; }
        currentCall = call;
        status.textContent = `Incoming call from ${call.parameters.From || 'unknown'}`;
        answer.hidden = false;
        decline.hidden = false;
        decline.textContent = 'Decline';
        call.on('accept', () => {
          answer.hidden = true;
          decline.textContent = 'Hang up';
          status.textContent = 'Incoming call connected';
        });
        for (const event of ['disconnect', 'cancel', 'reject', 'error'] as const) {
          call.on(event, () => resetCall(call));
        }
      });
      receiver.on('tokenWillExpire', () => {
        void getToken().then(nextToken => {
          if (device === receiver) receiver.updateToken(nextToken);
        }).catch(() => {
          if (device === receiver) status.textContent = 'Incoming call session expired. Sign in again.';
        });
      });
      receiver.on('error', error => { status.textContent = error.message; });
      await receiver.register();
      enable.textContent = 'Disable incoming calls';
      status.textContent = 'Available for incoming calls';
    } catch (error) {
      device?.destroy();
      device = undefined;
      status.textContent = error instanceof Error ? error.message : 'Could not enable incoming calls.';
    } finally {
      enable.disabled = false;
    }
  });

  answer.addEventListener('click', () => currentCall?.accept());
  decline.addEventListener('click', () => {
    const call = currentCall;
    if (!call) return;
    if (call.status() === 'pending') call.reject();
    else call.disconnect();
    resetCall(call);
  });
  window.addEventListener('pagehide', () => device?.destroy(), { once: true });
}
