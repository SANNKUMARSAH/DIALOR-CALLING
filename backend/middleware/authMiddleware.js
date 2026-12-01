
const supabaseAuth = require("../config/supabaseAuth");
const supabase = require("../config/supabaseLeads");

const verifyRole = (...roles) => async (req, res, next) => {
  try {
    // Get token from request header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token required",
      });
    }

    const token = authHeader.split(" ")[1];

    // Verify Supabase access token
    const { data, error } = await supabaseAuth.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    // Verify Admin role from database
    const { data: admin, error: adminError } = await supabase
      .from("users")
      .select("id, email, full_name, role")
      .eq("id", data.user.id)
      .in("role", roles)
      .maybeSingle();

    if (adminError || !admin) {
      return res.status(403).json({
        success: false,
        message: "DIALOR access denied",
      });
    }

    // Attach Admin details to request
    req.user = admin;

    next();

  } catch (error) {
    console.error("Authentication Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Authentication verification failed",
    });
  }
};

module.exports = verifyRole("admin");
module.exports.verifyRole = verifyRole;
