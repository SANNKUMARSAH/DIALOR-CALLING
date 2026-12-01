const { Router } = require("express");
const { verifyRole } = require("../middleware/authMiddleware");
const db = require("../config/supabaseLeads");

const router = Router();
const admin = verifyRole("admin");
const employee = verifyRole("employee");
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const resources = { leads: "name", tasks: "title" };

function isUuid(value) {
  return typeof value === "string" && uuid.test(value);
}

function route(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error("Workspace request failed:", error.code, error.message);
      res.status(500).json({
        success: false,
        message: "Workspace request failed."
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
    const { status, notes, followUpDate } = req.body ?? {};
    const statuses = table === "tasks"
      ? ["To Do", "In Progress", "Review", "Completed"]
      : ["New", "Contacted", "Interested", "Follow-up", "Lost"];

    if (!isUuid(req.params.id) || !statuses.includes(status)) {
      return invalid(res, "Invalid record or status.");
    }

    const update = { status, updated_at: new Date().toISOString() };

    if (table === "leads") {
      const validDate = followUpDate === null ||
        (typeof followUpDate === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(followUpDate) &&
          new Date(`${followUpDate}T00:00:00Z`).toJSON()?.slice(0, 10) === followUpDate);

      if (typeof notes !== "string" || notes.length > 10000 || !validDate) {
        return invalid(res, "Invalid notes or follow-up date.");
      }

      update.notes = notes;
      update.follow_up_date = followUpDate;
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
    .select("id,customer_name,called_at,notes,disposition,provider_status,duration_seconds")
    .eq("employee_user_id", req.user.id)
    .order("called_at", { ascending: false })
    .limit(100);

  reply(res, result);
}));

router.post("/mine/calls", employee, route(async (req, res) => {
  const { leadId, notes, disposition } = req.body ?? {};
  const dispositions = [
    "Interested", "Not Interested", "Follow-up Required", "No Answer", "Busy", "Call Back Later"
  ];

  if (!isUuid(leadId) || typeof notes !== "string" || notes.length > 10000 ||
      !dispositions.includes(disposition)) {
    return invalid(res, "Invalid call record.");
  }

  const lead = await db.from("leads")
    .select("id,name,phone")
    .eq("id", leadId)
    .eq("assigned_user_id", req.user.id)
    .maybeSingle();

  if (lead.error || !lead.data) return reply(res, lead, true);

  const result = await db.from("calls").insert({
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

module.exports = router;