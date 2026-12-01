const express = require("express");
const verifyAdmin = require("../middleware/authMiddleware");
const supabase = require("../config/supabaseLeads");

const router = express.Router();

const CUSTOMER_FIELDS = "id, name, phone, email, company, address, created_at";
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

router.get("/", verifyAdmin, async (_req, res) => {
  try {
    const { data, error } = await supabase
      .from("customers")
      .select(CUSTOMER_FIELDS)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true });

    if (error) throw error;

    return res.json({ success: true, data });
  } catch (error) {
    console.error("Failed to load customers:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to load customers.",
    });
  }
});

router.post("/", verifyAdmin, async (req, res) => {
  const body = req.body ?? {};
  const name = typeof body.name === "string" ? body.name.trim() : "";

  if (!name) {
    return res.status(400).json({
      success: false,
      message: "Customer name is required.",
    });
  }

  const customer = { name };

  for (const field of ["phone", "email", "company", "address"]) {
    const value = body[field];
    if (value == null) continue;

    if (typeof value !== "string") {
      return res.status(400).json({
        success: false,
        message: `${field} must be text.`,
      });
    }

    customer[field] = value.trim() || null;
  }

  try {
    const { data, error } = await supabase
      .from("customers")
      .insert(customer)
      .select(CUSTOMER_FIELDS)
      .single();

    if (error) throw error;

    return res.status(201).json({ success: true, data });
  } catch (error) {
    console.error("Failed to create customer:", error.message);
    return res.status(500).json({
      success: false,
      message: "Customer save nahi hua. Backend terminal check karo.",
    });
  }
});

router.delete("/:id", verifyAdmin, async (req, res) => {
  const { id } = req.params;

  if (!UUID_PATTERN.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid customer ID.",
    });
  }

  try {
    const { data, error } = await supabase
      .from("customers")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }

    return res.json({ success: true, data });
  } catch (error) {
    console.error("Failed to delete customer:", error.message);
    const linked = error.code === "23503";

    return res.status(linked ? 409 : 500).json({
      success: false,
      message: linked
        ? "Customer doosre records se linked hai."
        : "Customer delete nahi hua.",
    });
  }
});

module.exports = router;