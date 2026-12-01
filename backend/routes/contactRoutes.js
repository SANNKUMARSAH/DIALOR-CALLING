const { moduleRouter } = require("../services/moduleRouter");

module.exports = moduleRouter("contacts", "name", {
  name: "text", phone: "text", email: "text", company: "text",
  designation: "text", notes: "text", category: "text"
});
