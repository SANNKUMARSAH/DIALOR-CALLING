
const express = require("express");
const { loginAdmin, loginWorkspace } = require("../controllers/authController");

const router = express.Router();

// Admin Login
router.post("/login", loginAdmin);

router.post("/workspace/login", loginWorkspace);
router.use("/workspace", require("./workspaceRoutes"));

module.exports = router;
