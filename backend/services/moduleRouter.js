const { Router } = require("express");
const verifyAdmin = require("../middleware/authMiddleware");
const supabase = require("../config/supabaseLeads");

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function withResponse(handler) {
  return async (req, res) => {
    try {
      const { data, error, status } = await handler(req);
      if (error) throw error;
      return res.status(status || 200).json({ success: true, data });
    } catch (error) {
      const status = error.statusCode || (error.code === "23503" ? 409 : 500);
      if (status === 500) console.error("Module request failed:", error.code, error.message);
      const message = status === 500 ? "Database request failed."
        : status === 409 ? "This record has a missing or linked reference." : error.message;
      return res.status(status).json({ success: false, message });
    }
  };
}

function invalid(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function listRows(table, timestamp = "created_at") {
  return withResponse(async () => {
    const rows = [];
    const size = 500;
    for (let offset = 0; ; offset += size) {
      const { data, error } = await supabase.from(table).select("*")
        .order(timestamp, { ascending: false }).order("id")
        .range(offset, offset + size - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < size) return { data: rows };
    }
  });
}

function moduleRouter(table, required, fields) {
  const router = Router();
  router.use(verifyAdmin);
  router.get("/", listRows(table));

  function readRow(body) {
    const row = {};
    if (typeof body[required] !== "string" || !body[required].trim()) {
      invalid(`${required} is required.`);
    }

    for (const [field, type] of Object.entries(fields)) {
      const value = body[field];
      if (value == null || value === "") {
        if (value !== undefined) row[field] = null;
        continue;
      }
      if (type === "number") {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) invalid(`Invalid ${field}.`);
      } else {
        if (typeof value !== "string") invalid(`Invalid ${field}.`);
        if (type === "uuid" && !uuid.test(value)) invalid(`Select a saved record for ${field}.`);
        if (type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid(`Invalid ${field}.`);
      }
      row[field] = typeof value === "string" ? value.trim() : value;
    }
    return row;
  }

  router.post("/", withResponse(async req => ({
    ...await supabase.from(table).insert(readRow(req.body ?? {})).select("*").single(),
    status: 201
  })));

  router.patch("/:id", withResponse(async req => {
    if (!uuid.test(req.params.id)) invalid("Invalid record ID.");
    const result = await supabase.from(table)
      .update({ ...readRow(req.body ?? {}), updated_at: new Date().toISOString() })
      .eq("id", req.params.id).select("*").maybeSingle();
    if (!result.error && !result.data) invalid("Record not found.", 404);
    return result;
  }));

  router.delete("/:id", withResponse(async req => {
    if (!uuid.test(req.params.id)) invalid("Invalid record ID.");
    const result = await supabase.from(table).delete()
      .eq("id", req.params.id).select("id").maybeSingle();
    if (!result.error && !result.data) invalid("Record not found.", 404);
    return result;
  }));

  return router;
}

module.exports = { moduleRouter, listRows };
