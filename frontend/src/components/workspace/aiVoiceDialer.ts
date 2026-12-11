import { request, escape, type Lead } from './api';
import { voiceRequest } from './voice';
import type { Device, Call } from '@twilio/voice-sdk';

import { mountLiveControls } from './liveControls';
import type { VoiceSession } from './voice';
import type { Call as CallRow } from './api';

export async function renderAiVoiceDialer(box: HTMLElement, leadId = '') {
  box.innerHTML = '<p role="status">Loading dialer…</p>';
  try {
    const leads = await request<Lead[]>('/mine/leads');
    let calls: CallRow[] = [];
    let historyError = '';
    const refreshCalls = async () => {
      try { calls = await request<CallRow[]>('/mine/calls'); historyError = ''; }
      catch (error) { historyError = String(error); }
    };
    await refreshCalls();
    const initial = leads.find(lead => lead.id === leadId) || leads[0];
    let selectedId = initial?.id || '';
    let phone = initial?.phone || '+91';
    let outcome = '';
    let notes = '';
    let followDate = '';
    let followTime = '';
    let device: Device | undefined;
    let activeCall: Call | undefined;
    let callId: string | undefined;
    let recordLeadId = '';
    let starting = false;
    let saving = false;
    let detachControls: (() => void) | undefined;
    let status = 'Idle';
    const setStatus = (message: string) => {
      status = message;
      const line = box.querySelector('[data-dialer-status]');
      if (line) line.textContent = message;
    };
    const root = box.closest('#app');
    const incomingButton = () => root?.querySelector<HTMLButtonElement>('.incoming-calls [data-enable]');
    let incomingObserver: MutationObserver | undefined;

    const render = () => {
      const sel = leads.find((l) => String((l as any).id) === selectedId);
      const selPhone = (sel as any)?.phone || '';
      const showPhone = phone === '+91' && selPhone ? selPhone : phone;
      const callActive = !!activeCall;

      box.innerHTML = `
      <div class="ai-dialer-page">
        <div class="ai-dialer-grid">

          <!-- LEFT: Live Dialer -->
          <section class="dialer-card">
            <div class="dialer-card-head"><h2>Live Dialer</h2><span class="idle-pill" data-status-pill>${callActive ? '● Active' : '● Idle'}</span></div>

            <label class="field-label">Assigned Lead</label>
            <select class="dialer-input" data-lead-select ${callActive || starting || saving ? 'disabled' : ''}>
              <option value="">No lead selected</option>
              ${leads.map((l) => `<option value="${escape(String((l as any).id || ''))}" ${String((l as any).id) === selectedId ? 'selected' : ''}>${escape(l.name || '')} — ${escape((l as any).phone || '')}</option>`).join('')}
            </select>

            <label class="field-label">Phone Number</label>
            <input class="dialer-input" data-phone-input ${callActive || starting ? 'readonly' : ''} value="${escape(showPhone)}" placeholder="+91">

            <div class="dialer-keypad">
              ${[
                ['1', ''], ['2', 'ABC'], ['3', 'DEF'],
                ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
                ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'],
                ['*', ''], ['0', '+'], ['#', ''],
              ].map(([d, sub]) => `<button type="button" data-key="${d}"><strong>${d}</strong>${sub ? `<span>${sub}</span>` : ''}</button>`).join('')}
            </div>

            <button class="btn-start-call" data-start-call ${callActive || starting || saving ? 'disabled' : ''}>📞 Start Call</button>

            <div class="incoming-row">
              <span>Incoming Calls</span>
              <button type="button" class="toggle ${incomingButton()?.getAttribute('aria-pressed') === 'true' ? 'on' : ''}" data-incoming-toggle><span class="knob"></span></button>
            </div>

            <div class="dialor-action-grid" data-live-toolbar ${callActive ? 'style="display:none"' : ''}>
              <span class="dialor-timer" data-call-duration>00:00</span>
              <button type="button" data-action="mute">🎙️<span>Mute</span></button>
              <button type="button" data-action="hold">⏸️<span>Hold</span></button>
              <button type="button" data-action="transfer">🔀<span>Transfer</span></button>
              <button type="button" data-recording-indicator>⭕<span>Record</span></button>
              <button type="button" data-action="hangup" class="hangup-btn">📞<span>End Call</span></button>
            </div>
            <div data-live-host></div>
            <p role="status" data-dialer-status>${escape(status)}</p>
          </section>

          <!-- RIGHT -->
          <div class="ai-dialer-right">
            <section class="dialer-card">
              <h2>Call Disposition</h2>
              <label class="field-label">Outcome</label>
              <select class="dialer-input" data-outcome>
                <option value="">No outcome selected</option>
                ${['Interested', 'No Answer', 'Busy', 'Follow-up Required', 'Not Interested'].map((o) => `<option value="${o}" ${outcome === o ? 'selected' : ''}>${o}</option>`).join('')}
              </select>

              <label class="field-label">Call Notes</label>
              <textarea class="dialer-input" data-notes rows="4" placeholder="Add call notes...">${escape(notes)}</textarea>

              <label class="field-label">Follow-up (Optional)</label>
              <div class="follow-row">
                <input class="dialer-input" data-follow-date type="date" value="${escape(followDate)}">
                <select class="dialer-input" data-follow-time>
                  <option value="">Select time</option>
                  ${['09:00', '10:00', '11:00', '12:00', '15:00', '16:00', '17:00'].map((t) => `<option value="${t}" ${followTime === t ? 'selected' : ''}>${t}</option>`).join('')}
                </select>
              </div>

              <button class="btn-save-record" data-save-record ${!callId || callActive || starting || saving ? 'disabled' : ''}>Save Call Record</button>
            </section>

            <section class="dialer-card">
              <h2>Recent calls</h2>
              ${historyError ? `<p role="alert">${escape(historyError)}</p>` : calls.slice(0, 3).map((c) => `
                <div class="recent-row">
                  <strong>${escape(c.customer_name || c.phone || '')}</strong>
                  <span class="ws-muted">${escape(c.disposition || '')} · ${(c.called_at || '').slice(0, 10)}</span>
                </div>`).join('') || `
                <div class="recent-empty"><div class="recent-icon">📞</div><p>No recent calls</p></div>`}
            </section>
          </div>
        </div>
      </div>`;

      box.querySelector<HTMLSelectElement>('[data-lead-select]')?.addEventListener('change', event => {
        selectedId = (event.target as HTMLSelectElement).value;
        phone = leads.find(lead => lead.id === selectedId)?.phone || '+91';
        render();
      });
      const phoneInput = box.querySelector<HTMLInputElement>('[data-phone-input]')!;
      phoneInput.addEventListener('input', () => { phone = phoneInput.value; });
      box.querySelectorAll<HTMLElement>('[data-key]').forEach(button => button.addEventListener('click', () => {
        const digit = button.dataset.key!;
        if (activeCall) activeCall.sendDigits(digit);
        else if (!starting) { phone += digit; phoneInput.value = phone; }
      }));

      const toggle = box.querySelector<HTMLButtonElement>('[data-incoming-toggle]')!;
      toggle.addEventListener('click', () => {
        const control = incomingButton();
        if (!control) { setStatus('Incoming call service is unavailable.'); return; }
        const sync = () => {
          const enabled = control.getAttribute('aria-pressed') === 'true';
          toggle.classList.toggle('on', enabled);
          toggle.setAttribute('aria-pressed', String(enabled));
          if (!control.disabled) {
            incomingObserver?.disconnect();
            const message = control.parentElement?.querySelector('[role="status"]')?.textContent;
            if (message) setStatus(message);
          }
        };
        incomingObserver?.disconnect();
        incomingObserver = new MutationObserver(sync);
        incomingObserver.observe(control, { attributes: true, attributeFilter: ['aria-pressed', 'disabled'] });
        control.click();
        sync();
      });

      box.querySelector<HTMLSelectElement>('[data-outcome]')!.onchange = event => { outcome = (event.target as HTMLSelectElement).value; };
      box.querySelector<HTMLTextAreaElement>('[data-notes]')!.oninput = event => { notes = (event.target as HTMLTextAreaElement).value; };
      box.querySelector<HTMLInputElement>('[data-follow-date]')!.onchange = event => { followDate = (event.target as HTMLInputElement).value; };
      box.querySelector<HTMLSelectElement>('[data-follow-time]')!.onchange = event => { followTime = (event.target as HTMLSelectElement).value; };

      box.querySelector('[data-start-call]')?.addEventListener('click', async () => {
        if (starting || activeCall || saving) return;
        if (!selectedId) { setStatus('Select an assigned lead before starting the call.'); return; }
        const lead = leads.find(item => item.id === selectedId);
        const normalize = (value: string) => value.replace(/[\s()-]/g, '');
        if (!lead || normalize(phone) !== normalize(lead.phone)) {
          setStatus('Select the assigned lead whose number you want to call.');
          return;
        }
        starting = true;
        callId = undefined;
        outcome = notes = followDate = followTime = '';
        status = 'Connecting…';
        render();
        let session: VoiceSession | undefined;
        try {
          session = await voiceRequest<VoiceSession>('/session', { leadId: lead.id });
          if (session.simulated) {
            setStatus('Live calling is awaiting provider setup.');
            await refreshCalls();
            return;
          }
          if (!box.isConnected) {
            await voiceRequest(`/call/${session.callId}/cancel`, {});
            return;
          }
          const { Device: VoiceDevice } = await import('@twilio/voice-sdk');
          if (!box.isConnected) { await voiceRequest(`/call/${session.callId}/cancel`, {}); return; }
          const sessionDevice = new VoiceDevice(session.token);
          device = sessionDevice;
          sessionDevice.on('error', error => setStatus(error.message));
          const call = await sessionDevice.connect({ params: { Intent: session.intent } });
          if (!box.isConnected) { call.disconnect(); sessionDevice.destroy(); return; }
          const id = session.callId;
          activeCall = call;
          callId = id;
          recordLeadId = lead.id;
          status = 'Calling…';
          render();

          const finish = async (message: string) => {
            if (activeCall !== call) return;
            activeCall = undefined;
            detachControls?.();
            detachControls = undefined;
            if (device === sessionDevice) device = undefined;
            sessionDevice.destroy();
            status = message;
            render();
            await refreshCalls();
            if (box.isConnected && callId === id && !activeCall && !saving) render();
          };
          call.on('accept', () => setStatus('Connected'));
          for (const event of ['disconnect', 'cancel', 'reject'] as const) {
            call.on(event, () => void finish('Call ended. Add an outcome to update the saved record.'));
          }
          call.on('error', error => void finish(error.message));
          if (call.status() === 'open') setStatus('Connected');
          if (call.status() === 'closed') { await finish('Call ended.'); return; }
          detachControls = mountLiveControls(box.querySelector('[data-live-host]')!, call, id, {
            hangup: () => { call.disconnect(); void finish('Call ended.'); },
            readNotes: () => notes,
            updateNotes: value => { notes = value; }
          });
        } catch (error) {
          device?.destroy();
          device = undefined;
          if (session && !session.simulated) {
            await voiceRequest(`/call/${session.callId}/cancel`, {}).catch(console.error);
          }
          setStatus(error instanceof Error ? error.message : 'Start call failed.');
        } finally {
          starting = false;
          if (!activeCall && box.isConnected) render();
        }
      });

      box.querySelector('[data-save-record]')?.addEventListener('click', async () => {
        if (!callId || activeCall || saving || starting) return;
        if (!outcome) { setStatus('Select a call outcome.'); return; }
        if (followTime && !followDate) { setStatus('Select a follow-up date.'); return; }
        saving = true;
        render();
        try {
          await request('/mine/calls', {
            leadId: recordLeadId, callId, disposition: outcome, notes,
            ...(followDate ? { followUpDate: followDate, followUpTime: followTime || null } : {})
          }, 'POST');
          await refreshCalls();
          setStatus('Call record saved.');
        } catch (error) {
          setStatus(error instanceof Error ? error.message : 'Could not save call record.');
        } finally { saving = false; if (box.isConnected) render(); }
      });
    };

    render();
  } catch (e) {
    box.innerHTML = `<p role="status">${e instanceof Error ? escape(e.message) : 'Failed.'}</p>`;
  }
}