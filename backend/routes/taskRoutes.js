const { moduleRouter } = require("../services/moduleRouter");

module.exports = moduleRouter("tasks", "title", {
  title: "text", description: "text", status: "text", priority: "text",
  assigned_to: "text", project_id: "uuid", due_date: "date"
});
