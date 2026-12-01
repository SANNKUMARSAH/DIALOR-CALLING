const express = require('express');

const router = express.Router();
const supabaseAuth = require('../config/supabaseAuth');
const supabase = require('../config/supabaseLeads');

// Auth middleware using Supabase token (matches authMiddleware.js pattern)
async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ success: false, message: 'Login required.' });
  try {
    const { data, error } = await supabaseAuth.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ success: false, message: 'Session expired.' });
    // Get user profile from users table
    const { data: profile } = await supabase
      .from('users')
      .select('id, email, full_name, role')
      .eq('id', data.user.id)
      .maybeSingle();
    if (!profile) return res.status(403).json({ success: false, message: 'Profile not found.' });
    req.user = profile;
    next();
  } catch (e) {
    return res.status(401).json({ success: false, message: 'Auth failed.' });
  }
}

// Live Dialer — Start Call
router.post('/call', auth, async (req, res) => {
  const { leadId, to } = req.body || {};
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_PHONE_NUMBER) {
    // Twilio not configured — save simulation log, do NOT fake a real call
    const { data: lead } = leadId ? await supabase.from('leads').select('name,phone').eq('id', leadId).maybeSingle() : { data: null };
    await supabase.from('calls').insert({
      employee_user_id: req.user.id,
      lead_id: leadId || null,
      customer_name: lead?.name || 'Unknown',
      disposition: 'Simulation',
      notes: 'Twilio number not configured yet.',
      called_at: new Date().toISOString(),
      provider_status: 'awaiting_provider'
    });
    return res.json({ success: true, data: { simulated: true, message: 'Live calling is awaiting provider setup. Log saved.' } });
  }
  try {
    const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const { data: lead } = leadId ? await supabase.from('leads').select('name,phone').eq('id', leadId).maybeSingle() : { data: null };
    const number = to || lead?.phone;
    if (!number) return res.status(400).json({ success: false, message: 'No phone number.' });
    const call = await twilio.calls.create({
      to: number,
      from: process.env.TWILIO_PHONE_NUMBER,
      url: `${process.env.PUBLIC_BASE_URL}/api/voice/twiml`,
      statusCallback: `${process.env.PUBLIC_BASE_URL}/api/voice/status`,
      statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed']
    });
    await supabase.from('calls').insert({
      employee_user_id: req.user.id,
      lead_id: leadId || null,
      customer_name: lead?.name || number,
      disposition: 'Calling',
      notes: '',
      called_at: new Date().toISOString(),
      provider_status: 'initiated',
      provider_call_sid: call.sid
    });
    res.json({ success: true, data: { sid: call.sid } });
  } catch (e) {
    console.error('[VoiceRoute] Twilio error:', e.message);
    res.status(500).json({ success: false, message: e.message });
  }
});

// Twilio TwiML — played when call connects
router.post('/twiml', (_req, res) => {
  res.type('text/xml').send(`<?xml version="1.0" encoding="UTF-8"?><Response><Say>Hello, this is DIALOR CALLING.</Say></Response>`);
});

// Twilio status callback — updates call record when call ends
router.post('/status', express.urlencoded({ extended: false, limit: '16kb' }), async (req, res) => {
  const base = process.env.PUBLIC_BASE_URL?.replace(/\/$/, '');
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!base || !token || !require('twilio').validateRequest(
    token, req.get('X-Twilio-Signature') || '', base + req.originalUrl, req.body || {}
  )) return res.sendStatus(403);
  const { CallSid, CallStatus, CallDuration } = req.body || {};
  if (CallSid) {
    await supabase.from('calls').update({
      provider_status: CallStatus || 'completed',
      duration_seconds: CallDuration ? Number(CallDuration) : null
    }).eq('provider_call_sid', CallSid);
  }
  res.json({ success: true });
});

module.exports = router;
