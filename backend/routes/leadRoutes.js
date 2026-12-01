const express = require("express");
const verifyAdmin = require("../middleware/authMiddleware");
const {
  listLeads,
  createLead,
  updateLead,
  removeLead,
} = require("../controllers/leadController");

const router = express.Router();

router.get("/", verifyAdmin, listLeads);
router.post("/", verifyAdmin, createLead);
router.patch("/:id", verifyAdmin, updateLead);
router.delete("/:id", verifyAdmin, removeLead);
router.post(
  "/:id/convert",
  require("../middleware/authMiddleware"),
  require("../controllers/leadController").convertLead
);
module.exports = router;