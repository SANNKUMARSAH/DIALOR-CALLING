const supabase = require("../config/supabaseLeads");

const OPTIONAL_FIELDS = [
  "email",
  "company",
  "source",
  "status",
  "priority",
  "follow_up_date",
  "notes",
];

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function readLead(body, isUpdate = false) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";

  if (!name || !phone) {
    return { error: "Name and phone are required." };
  }

  const lead = { name, phone };

  for (const field of OPTIONAL_FIELDS) {
    const value = body[field];
    if (value == null) continue;

    if (typeof value !== "string") {
      return { error: `${field} must be text.` };
    }

    const trimmed = value.trim();

    if (trimmed || isUpdate) {
      lead[field] = field === "follow_up_date" && !trimmed ? null : trimmed;
    }
  }

  const date = lead.follow_up_date;

  if (date) {
    const parsedDate = new Date(`${date}T00:00:00Z`);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      return {
        error: "Follow-up date must be a valid date in YYYY-MM-DD format.",
      };
    }
  }

  return { lead };
}

async function resolveAssignment(body, lead) {
  if (!Object.hasOwn(body, "assigned_to")) return;
  const value = typeof body.assigned_to === "string" ? body.assigned_to.trim() : "";
  if (body.assigned_to !== null && typeof body.assigned_to !== "string") {
    return "Enter an employee name or ID.";
  }
  if (!value) { lead.assigned_user_id = null; return; }

  const query = supabase.from("users").select("id").eq("role", "employee");
  const { data, error } = await query.eq(UUID_PATTERN.test(value) ? "id" : "full_name", value).limit(2);
  if (error) throw error;
  if (data.length !== 1) return "Employee not found or name is ambiguous. Enter the employee ID.";
  lead.assigned_user_id = data[0].id;
}

async function listLeads(req, res) {
  try {
    const leads = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from("leads").select("*")
        .order("created_at", { ascending: false }).order("id").range(offset, offset + pageSize - 1);
      if (error) throw error;
      leads.push(...data);
      if (data.length < pageSize) break;
    }
    return res.json({ success: true, data: leads });
  } catch (error) {
    console.error("Failed to load leads:", error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to load leads.",
    });
  }
}

async function createLead(req, res) {
  const { lead, error: validationError } = readLead(req.body ?? {});

  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    const assignmentError = await resolveAssignment(req.body ?? {}, lead);
    if (assignmentError) return res.status(400).json({ success: false, message: assignmentError });

    const { data, error } = await supabase
      .from("leads")
      .insert(lead)
      .select("*")
      .single();

    if (error) throw error;

    return res.status(201).json({ success: true, data });
  } catch (error) {
    console.error("Failed to create lead:", error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create lead.",
    });
  }
}

async function updateLead(req, res) {
  const { id } = req.params;

  if (!UUID_PATTERN.test(id)) {
    return res.status(400).json({ success: false, message: "Invalid lead ID." });
  }

  const { lead, error: validationError } = readLead(req.body ?? {}, true);

  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    const assignmentError = await resolveAssignment(req.body ?? {}, lead);
    if (assignmentError) return res.status(400).json({ success: false, message: assignmentError });

    const { data, error } = await supabase
      .from("leads")
      .update({ ...lead, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({ success: false, message: "Lead not found." });
    }

    return res.json({ success: true, data });
  } catch (error) {
    console.error("Failed to update lead:", error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Could not update the lead.",
    });
  }
}

async function removeLead(req, res) {
  const { id } = req.params;

  if (!UUID_PATTERN.test(id)) {
    return res.status(400).json({ success: false, message: "Invalid lead ID." });
  }

  try {
    const { data, error } = await supabase
      .from("leads")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({ success: false, message: "Lead not found." });
    }

    return res.json({ success: true, data });
  } catch (error) {
    console.error("Failed to delete lead:", error.message);
    return res.status(error.code === "23503" ? 409 : 500).json({
      success: false,
      message: error.code === "23503"
        ? "This lead is linked to other records and cannot be deleted."
        : error.message || "Could not delete the lead.",
    });
  }
}

async function convertLead(req, res) {
  const { id } = req.params;

  if (!UUID_PATTERN.test(id)) {
    return res.status(400).json({ success: false, message: "Invalid lead ID." });
  }

  try {
    const { data, error } = await supabase.rpc("convert_lead_to_customer", {
      p_lead_id: id,
    });

    if (error) throw error;

    if (!data?.id) {
      throw new Error("Conversion did not return a customer ID.");
    }

    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Failed to convert lead:", error.code, error.message);
    return res.status(500).json({
      success: false,
      message: "Could not convert the lead. Check the backend terminal.",
    });
  }
}

module.exports = { listLeads, createLead, updateLead, removeLead, convertLead };