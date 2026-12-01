
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const authRoutes = require("./routes/authRoutes");
const verifyAdmin = require("./middleware/authMiddleware");
const leadRoutes = require("./routes/leadRoutes");
const customerRoutes = require("./routes/customerRoutes");
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Health Check API
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "DIALOR CALLING Backend Server is Running!",
  });
});

// Authentication Routes (includes /api/auth/workspace/* via authRoutes internals)
app.use("/api/auth", authRoutes);
// Voice routes — only mount once
app.use("/api/voice", require("./routes/voiceRoutes"));
app.use("/api/browser-voice", require("./routes/browserVoiceRoutes"));
app.use("/api/leads", leadRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/calls", require("./routes/callRoutes"));
app.use("/api/contacts", require("./routes/contactRoutes"));
app.use("/api/projects", require("./routes/projectRoutes"));
app.use("/api/tasks", require("./routes/taskRoutes"));
// Admin Profile API
app.get("/api/admin/profile", verifyAdmin, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Admin authenticated successfully",
    user: req.user,
  });
});

// Start Server
const PORT = Number(process.env.PORT || 5000);
const server = app.listen(PORT);

server.once("listening", () => {
  console.log(`DIALOR Server running on port ${PORT} (PID ${process.pid})`);
});

server.once("error", (error) => {
  console.error(`DIALOR startup failed: ${error.code || "ERROR"} - ${error.message}`);
  process.exitCode = 1;
});
