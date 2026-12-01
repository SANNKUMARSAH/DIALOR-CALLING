const express = require("express");
const { randomUUID, createHash } = require("node:crypto");
const jwt = require("jsonwebtoken");
const { verifyRole } = require("../middleware/authMiddleware");
const db = require("../config/supabaseLeads");

const router = express.Router();
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const phonePattern = /^\+[1-9]\d{7,14}$/;
const checkUser = verifyRole("admin", "employee");
const keys = ["TWILIO_ACCOUNT_SID", "TWILIO_API_KEY_SID", "TWILIO_API_KEY_SECRET",
  "TWILIO_AUTH_TOKEN", "TWILIO_TWIML_APP_SID", "TWILIO_CALLER_ID", "VOICE_PUBLIC_URL",
  "VOICE_ALLOWED_PREFIXES"];

router.use((req, res, next) => {
  if (keys.some(key => !process.env[key])) {
    return res.status(503).json({ success: false, message: "Live calling is awaiting provider setup." });
  }
  next();
});

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function route(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error("Voice request failed:", error.code || error.name);
      fail(res, 500, "Voice request failed. Check the backend logs.");
    }
  };
}

function voiceToken(identity, grant) {
  const { AccessToken } = require("twilio").jwt;
  const token = new AccessToken(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_API_KEY_SID,
    process.env.TWILIO_API_KEY_SECRET, { identity, ttl: 300 });
  token.addGrant(new AccessToken.VoiceGrant(grant));
  return token.toJwt();
}

router.post("/incoming/token", checkUser, route(async (req, res) => {
  if (req.user.id !== process.env.VOICE_INBOUND_USER_ID) {
    return fail(res, 403, "Incoming calls are assigned to a different user.");
  }
  res.json({ success: true, data: { token: voiceToken(req.user.id, { incomingAllow: true }) } });
}));

router.post("/session", checkUser, route(async (req, res) => {
  const { leadId, phone } = req.body ?? {};
  let lead = null;
  if (req.user.role === "employee" || leadId) {
    if (typeof leadId !== "string" || !uuid.test(leadId)) {
      return fail(res, 400, "Choose an assigned lead.");
    }
    let query = db.from("leads").select("id,name,phone").eq("id", leadId);
    if (req.user.role === "employee") query = query.eq("assigned_user_id", req.user.id);
    const result = await query.maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) return fail(res, 404, "Lead is unavailable.");
    lead = result.data;
  }
  const to = String(lead?.phone ?? phone ?? "").replace(/[\s()-]/g, "");
  const prefixes = process.env.VOICE_ALLOWED_PREFIXES.split(",").map(value => value.trim())
    .filter(value => /^\+[1-9]\d{0,6}$/.test(value));
  if (!phonePattern.test(to) || !prefixes.some(prefix => to.startsWith(prefix))) {
    return fail(res, 400, "Use a permitted international number, including its country code.");
  }

  const identity = req.user.id;
  const token = voiceToken(identity, { outgoingApplicationSid: process.env.TWILIO_TWIML_APP_SID });
  const callId = randomUUID();
  const intent = jwt.sign({
    id: callId, to, leadId: lead?.id ?? null, name: lead?.name ?? null
  }, process.env.TWILIO_API_KEY_SECRET, { subject: identity, audience: "dialor-voice", expiresIn: "2m" });
  res.json({ success: true, data: { token, intent, callId } });
}));

function publicUrl(path) {
  return process.env.VOICE_PUBLIC_URL.replace(/\/$/, "") + path;
}

router.use(express.urlencoded({ extended: false, limit: "16kb" }));

function verifyWebhook(req, res, next) {
  const twilio = require("twilio");
  const valid = twilio.validateRequest(process.env.TWILIO_AUTH_TOKEN,
    req.get("X-Twilio-Signature") || "", publicUrl(req.originalUrl), req.body || {});
  if (!valid || req.body.AccountSid !== process.env.TWILIO_ACCOUNT_SID) {
    return res.sendStatus(403);
  }
  next();
}

router.post("/dial", verifyWebhook, route(async (req, res) => {
  const twilio = require("twilio");
  let intent;
  try {
    intent = jwt.verify(req.body.Intent, process.env.TWILIO_API_KEY_SECRET,
      { audience: "dialor-voice", algorithms: ["HS256"] });
  } catch {
    return res.sendStatus(403);
  }
  const parentSid = req.body.CallSid;
  if (req.body.From !== `client:${intent.sub}` || !/^CA[a-f0-9]{32}$/i.test(parentSid)) {
    return res.sendStatus(403);
  }

  const { data, error } = await db.from("calls").upsert({
    id: intent.id, phone: intent.to, customer_name: intent.name, lead_id: intent.leadId,
    employee_user_id: intent.sub, duration_seconds: 0, direction: "outbound",
    provider_call_sid: parentSid, provider_status: "dialing"
  }, { onConflict: "id", ignoreDuplicates: true }).select("id");
  if (error) throw error;
  if (!data.length) {
    const existing = await db.from("calls").select("provider_call_sid,provider_status")
      .eq("id", intent.id).single();
    if (existing.error) throw existing.error;
    if (existing.data.provider_call_sid !== parentSid ||
        existing.data.provider_status !== "dialing") return res.sendStatus(409);
  }

  const response = new twilio.twiml.VoiceResponse();
  response.dial({ callerId: process.env.TWILIO_CALLER_ID, answerOnBridge: true, timeLimit: 3600,
    }).number({
      statusCallback: publicUrl(`/api/browser-voice/result?id=${intent.id}&parent=${parentSid}`),
      statusCallbackEvent: ["completed"], statusCallbackMethod: "POST"
    }, intent.to);
  res.type("text/xml").send(response.toString());
}));

router.post("/result", verifyWebhook, route(async (req, res) => {
  const { id, parent } = req.query;
  const { CallStatus, CallDuration } = req.body;
  const duration = Number(CallDuration ?? 0);
  if (typeof id !== "string" || !uuid.test(id) ||
      typeof parent !== "string" || !/^CA[a-f0-9]{32}$/i.test(parent) ||
      !["completed", "busy", "no-answer", "failed", "canceled"].includes(CallStatus) ||
      !Number.isInteger(duration) || duration < 0 || duration > 86400) return res.sendStatus(400);

  const { error } = await db.from("calls").update({
    provider_status: CallStatus, duration_seconds: duration
  }).eq("id", id).eq("provider_call_sid", parent).eq("provider_status", "dialing");
  if (error) throw error;
  res.sendStatus(204);
}));

router.post("/incoming", verifyWebhook, route(async (req, res) => {
  const { CallSid, From, To } = req.body;
  const userId = process.env.VOICE_INBOUND_USER_ID;
  const response = new (require("twilio").twiml.VoiceResponse)();
  if (!uuid.test(userId || "") || To !== process.env.VOICE_INBOUND_NUMBER ||
      !/^CA[a-f0-9]{32}$/i.test(CallSid || "")) {
    return res.sendStatus(403);
  }

  const hash = createHash("sha256").update(CallSid).digest("hex");
  const id = [hash.slice(0, 8), hash.slice(8, 12), hash.slice(12, 16),
    hash.slice(16, 20), hash.slice(20, 32)].join("-");
  const { error } = await db.from("calls").upsert({
    id, direction: "inbound", phone: phonePattern.test(From || "") ? From : "Unknown",
    employee_user_id: userId, provider_call_sid: CallSid, provider_status: "ringing",
    duration_seconds: 0
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;

  response.dial({ action: publicUrl("/api/browser-voice/incoming/result"), timeout: 25,
    answerOnBridge: true }).client(userId);
  res.type("text/xml").send(response.toString());
}));

router.post("/incoming/result", verifyWebhook, route(async (req, res) => {
  const { CallSid, DialCallStatus, DialCallDuration } = req.body;
  const duration = Number(DialCallDuration || 0);
  if (!/^CA[a-f0-9]{32}$/i.test(CallSid || "") ||
      !["completed", "answered", "busy", "no-answer", "failed", "canceled"].includes(DialCallStatus) ||
      !Number.isInteger(duration) || duration < 0 || duration > 86400) return res.sendStatus(400);

  const { error } = await db.from("calls").update({
    provider_status: DialCallStatus, duration_seconds: duration
  }).eq("provider_call_sid", CallSid).eq("direction", "inbound").eq("provider_status", "ringing");
  if (error) throw error;
  const response = new (require("twilio").twiml.VoiceResponse)();
  response.hangup();
  res.type("text/xml").send(response.toString());
}));

module.exports = router;
