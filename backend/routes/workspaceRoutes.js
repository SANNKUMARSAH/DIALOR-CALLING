const { Router } = require("express");
const { verifyRole } = require("../middleware/authMiddleware");
const db = require("../config/supabaseLeads");

const { loginWorkspace } = require("../controllers/authController");
const recovery = require("./passwordRecovery");
const router = Router();
router.post("/login", loginWorkspace);
router.use(recovery);
const admin = verifyRole("admin");
const employee = verifyRole("employee");
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const resources = { leads: "name", tasks: "title" };

function isUuid(value) {
  return typeof value === "string" && uuid.test(value);
}

function isDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value;
}

function route(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error("Workspace request failed:", error.code, error.message);
      res.status(500).json({
        success: false,
        message: error.message || "Workspace request failed."
      });
    }
  };
}

function reply(res, result, checkMissing = false) {
  if (result.error) throw result.error;

  if (checkMissing && !result.data) {
    return res.status(404).json({
      success: false,
      message: "Record not found."
    });
  }

  return res.json({ success: true, data: result.data });
}

function invalid(res, message) {
  return res.status(400).json({ success: false, message });
}

router.get("/me", verifyRole("admin", "employee"), (req, res) => {
  reply(res, { data: req.user });
});

router.get("/employees", admin, route(async (_req, res) => {
  const result = await db.from("users")
    .select("id,full_name,email")
    .eq("role", "employee")
    .order("email");

  reply(res, result);
}));

router.post("/employees", admin, route(async (req, res) => {
  const { userId, fullName } = req.body ?? {};

  if (!isUuid(userId) ||
      typeof fullName !== "string" ||
      !fullName.trim() ||
      fullName.length > 200) {
    return invalid(res, "Enter a valid Supabase Auth user ID and name.");
  }

  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error && error.status !== 404) throw error;
  if (!data?.user?.email) {
    return invalid(res, "Supabase Auth user not found.");
  }

  const result = await db.from("users").insert({
    id: userId,
    email: data.user.email,
    full_name: fullName.trim(),
    role: "employee"
  }).select("id").single();

  if (result.error?.code === "23505") {
    return invalid(res, "This account already has a workspace profile.");
  }

  reply(res, result);
}));

for (const [table, label] of Object.entries(resources)) {
  router.get(`/assignments/${table}`, admin, route(async (_req, res) => {
    const result = await db.from(table)
      .select(`id,${label},assigned_user_id`)
      .order(label)
      .limit(1000);

    reply(res, result);
  }));

  router.patch(`/assignments/${table}/:id`, admin, route(async (req, res) => {
    const { employeeId } = req.body ?? {};

    if (!isUuid(req.params.id) || (employeeId !== null && !isUuid(employeeId))) {
      return invalid(res, "Invalid record or employee.");
    }

    if (employeeId) {
      const profile = await db.from("users")
        .select("id")
        .eq("id", employeeId)
        .eq("role", "employee")
        .maybeSingle();

      if (profile.error) throw profile.error;
      if (!profile.data) return invalid(res, "Employee account not found.");
    }

    const result = await db.from(table).update({
      assigned_user_id: employeeId,
      updated_at: new Date().toISOString()
    }).eq("id", req.params.id).select("id").maybeSingle();

    reply(res, result, true);
  }));

  router.get(`/mine/${table}`, employee, route(async (req, res) => {
    const result = await db.from(table)
      .select("*")
      .eq("assigned_user_id", req.user.id)
      .order("created_at", { ascending: false })
      .limit(1000);

    reply(res, result);
  }));

  router.patch(`/mine/${table}/:id`, employee, route(async (req, res) => {
    const { status, notes, followUpDate, callId } = req.body ?? {};
    const statuses = table === "tasks"
      ? ["To Do", "In Progress", "Review", "Completed"]
      : ["New", "Contacted", "Interested", "Follow-up", "Lost"];

    if (!isUuid(req.params.id) || !statuses.includes(status)) {
      return invalid(res, "Invalid record or status.");
    }

    const update = { status, updated_at: new Date().toISOString() };

    if (table === "leads") {
      const validDate = followUpDate === null || isDate(followUpDate);

      if (typeof notes !== "string" || notes.length > 10000 || !validDate) {
        return invalid(res, "Invalid notes or follow-up date.");
      }

      update.notes = notes;
      update.follow_up_date = followUpDate;
      if (followUpDate === null) { update.follow_up_time = null; update.follow_up_call_id = null; }

      if (callId != null) {
        if (!isUuid(callId)) return invalid(res, "Invalid call ID.");
        const call = await db.from("calls").select("id")
          .eq("id", callId).eq("lead_id", req.params.id)
          .or(`user_id.eq.${req.user.id},and(user_id.is.null,employee_user_id.eq.${req.user.id})`)
          .maybeSingle();
        if (call.error || !call.data) return reply(res, call, true);
        update.follow_up_call_id = call.data.id;
      }
    }

    const result = await db.from(table)
      .update(update)
      .eq("id", req.params.id)
      .eq("assigned_user_id", req.user.id)
      .select("id")
      .maybeSingle();

    reply(res, result, true);
  }));
}

router.post("/mine/leads", employee, route(async (req, res) => {
  const { name, phone } = req.body ?? {};

  if (typeof name !== "string" || !name.trim() || name.length > 200 ||
      typeof phone !== "string" || !/^[+\d][\d\s()-]{5,18}$/.test(phone.trim())) {
    return invalid(res, "Enter a name and valid phone number.");
  }

  const result = await db.from("leads").insert({
    name: name.trim(),
    phone: phone.trim(),
    status: "New",
    assigned_user_id: req.user.id
  }).select("id").single();

  reply(res, result);
}));

router.get("/mine/calls", employee, route(async (req, res) => {
  const result = await db.from("calls")
    .select("id,customer_name,phone,lead_id,called_at,notes,disposition,provider_status,duration_seconds,recording_url,live_events,direction")
    .or(`user_id.eq.${req.user.id},and(user_id.is.null,employee_user_id.eq.${req.user.id}),live_agent_id.eq.${req.user.id}`)
    .order("called_at", { ascending: false })
    .limit(100);

  reply(res, result);
}));

router.post("/mine/calls", employee, route(async (req, res) => {
  const { leadId, notes, disposition, callId, followUpDate, followUpTime } = req.body ?? {};
  const dispositions = [
    "Interested", "Not Interested", "Follow-up Required", "No Answer", "Busy", "Call Back Later"
  ];

  if (!isUuid(leadId) || typeof notes !== "string" || notes.length > 10000 ||
      !dispositions.includes(disposition)) {
    return invalid(res, "Invalid call record.");
  }

  if (followUpDate !== undefined &&
      (!isUuid(callId) || !isDate(followUpDate) ||
        (followUpTime != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(followUpTime)))) {
    return invalid(res, "Invalid follow-up date or time.");
  }

  const lead = await db.from("leads")
    .select("id,name,phone")
    .eq("id", leadId)
    .eq("assigned_user_id", req.user.id)
    .maybeSingle();

  if (lead.error || !lead.data) return reply(res, lead, true);

  if (callId) {
    if (!isUuid(callId)) return invalid(res, "Invalid call ID.");
    if (followUpDate !== undefined) {
      const followUp = await db.rpc("save_employee_call_follow_up", {
        p_user_id: req.user.id, p_lead_id: leadId, p_call_id: callId,
        p_notes: notes, p_disposition: disposition,
        p_follow_up_date: followUpDate, p_follow_up_time: followUpTime ?? null
      });
      return reply(res, followUp, true);
    }
    const result = await db.from("calls").update({ notes, disposition })
      .eq("id", callId).eq("lead_id", leadId)
      .or(`user_id.eq.${req.user.id},and(user_id.is.null,employee_user_id.eq.${req.user.id})`)
      .select("id").maybeSingle();
    return reply(res, result, true);
  }
  const result = await db.from("calls").insert({
    user_id: req.user.id,
    lead_id: lead.data.id,
    customer_name: lead.data.name,
    phone: lead.data.phone,
    employee_user_id: req.user.id,
    notes,
    disposition,
    status: null
  }).select("id").single();

  reply(res, result);
}));

router.get("/dialer/leads", admin, route(async (_req, res) => {
  reply(res, await db.from("leads").select("id,name,phone").order("name"));
}));
router.get("/calendar", admin, route(async (_req, res) => {
  const [events, leads] = await Promise.all([
    db.from("calendar_events").select("*").order("event_date"),
    db.from("leads").select("id,name,phone,notes,follow_up_date,follow_up_call_id").or("follow_up_date.not.is.null,follow_up_call_id.not.is.null")
  ]);
  if (events.error || leads.error) throw events.error || leads.error;
  reply(res, { data: { events: events.data, leads: leads.data } });
}));
router.post("/calendar", admin, route(async (req, res) => {
  const { title, date } = req.body ?? {};
  if (typeof title !== "string" || !title.trim() || title.length > 200 ||
      typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return invalid(res, "Enter a title and date.");
  reply(res, await db.from("calendar_events").insert({ title: title.trim(), event_date: date, user_id: req.user.id }).select().single());
}));
router.delete("/calendar/:id", admin, route(async (req, res) => {
  if (!isUuid(req.params.id)) return invalid(res, "Invalid calendar event ID.");
  reply(res, await db.from("calendar_events").delete().eq("id", req.params.id).select("id").maybeSingle(), true);
}));
router.patch("/calendar/follow-up/:id", admin, route(async (req, res) => {
  if (!isUuid(req.params.id)) return invalid(res, "Invalid follow-up ID.");
  const source = req.body.source;
  if (source === "lead") return reply(res, await db.from("leads").update({ follow_up_date: null }).eq("id", req.params.id).select("id").maybeSingle(), true);
  reply(res, await db.from("calls").update({ follow_up_hidden_from_calendar: true }).eq("id", req.params.id).select("id").maybeSingle(), true);
}));
module.exports = router;