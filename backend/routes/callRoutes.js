const express = require("express");
const verifyAdmin = require("../middleware/authMiddleware");
const supabase = require("../config/supabaseLeads");

const { listRows } = require("../services/moduleRouter");

const router = express.Router();
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

router.get("/", verifyAdmin, listRows("calls", "called_at"));

router.post("/", verifyAdmin, async (req, res) => {
  const { id, phone, durationSeconds, notes, customer, disposition, followUp } = req.body ?? {};

  if (
    typeof id !== "string" ||
    !UUID_PATTERN.test(id) ||
    typeof phone !== "string" ||
    !/^[+\d][\d\s()-]{5,18}$/.test(phone.trim()) ||
    !Number.isInteger(durationSeconds) ||
    durationSeconds < 0 ||
    durationSeconds > 2147483647 ||
    typeof notes !== "string" ||
    (customer != null && typeof customer !== "string") ||
    (disposition != null && typeof disposition !== "string") ||
    (followUp != null && (typeof followUp !== "object" || Array.isArray(followUp)))
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid call record. Check the phone number and timer.",
    });
  }

  try {
    const { error } = await supabase.from("calls").upsert(
      {
        id,
        employee_user_id: req.user.id,
        phone: phone.trim(),
        duration_seconds: durationSeconds,
        notes: notes.trim() || null,
        customer_name: customer?.trim() || null,
        disposition: disposition?.trim() || null,
        follow_up: followUp ?? null,
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

    if (error) throw error;

    return res.status(201).json({ success: true, data: { id } });
  } catch (error) {
    console.error("Failed to save call:", error.code, error.message);
    return res.status(500).json({
      success: false,
      message: "Call log save nahi hua. Backend terminal check karo.",
    });
  }
});

router.patch("/:id", verifyAdmin, async (req, res) => {
  const { id } = req.params;
  const { notes, customer, disposition, followUp } = req.body ?? {};
  if (!UUID_PATTERN.test(id) || typeof notes !== "string" ||
      typeof customer !== "string" || typeof disposition !== "string" ||
      (followUp != null && (typeof followUp !== "object" || Array.isArray(followUp)))) {
    return res.status(400).json({ success: false, message: "Invalid call disposition." });
  }

  const { data, error } = await supabase.from("calls").update({
    notes: notes.trim() || null,
    customer_name: customer.trim() || null,
    disposition: disposition.trim() || null,
    follow_up: followUp ?? null,
  }).eq("id", id).eq("employee_user_id", req.user.id)
    .eq("direction", "outbound").select("id").maybeSingle();
  if (error) {
    console.error("Failed to save call disposition:", error.code);
    return res.status(500).json({ success: false, message: "Could not save the call disposition." });
  }
  if (!data) {
    return res.status(404).json({
      success: false, message: "The provider call has not appeared in history yet. Check the voice webhook and retry."
    });
  }
  return res.json({ success: true, data });
});

module.exports = router;