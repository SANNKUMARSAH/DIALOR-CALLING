const { moduleRouter } = require("../services/moduleRouter");

module.exports = moduleRouter("projects", "name", {
  name: "text", description: "text", status: "text", priority: "text",
  client_name: "text", customer_id: "uuid", budget: "number",
  start_date: "date", end_date: "date"
});
