const supabaseAuth = require("../config/supabaseAuth");
const supabase = require("../config/supabaseLeads");

exports.loginAdmin = async (req, res) => {
  try {
    const body = req.body ?? {};
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const { data, error } = await supabaseAuth.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.user || !data?.session) {
      console.warn("[Admin login] Supabase sign-in failed", {
        code: error?.code ?? "NO_SESSION",
        status: error?.status,
        message: error?.message ?? "Supabase did not return a user or session",
      });

      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const { data: admin, error: adminError } = await supabase
      .from("users")
      .select("id, email, full_name, role")
      .eq("id", data.user.id)
      .in("role", req.rolesForLogin || ["admin"])
      .maybeSingle();

    if (adminError || !admin) {
      console.warn("[Admin profile check] Admin verification failed", {
        code: adminError?.code ?? "NO_MATCH",
        message: adminError?.message ?? "No matching admin profile",
      });

      return res.status(403).json({
        success: false,
        message: "DIALOR access denied",
      });
    }

    return res.status(200).json({
      success: true,
      message: "DIALOR login successful",
      user: admin,
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  } catch (error) {
    console.error("[Admin login] Unexpected error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
exports.loginWorkspace = (req, res) => {
  req.rolesForLogin = ["admin", "employee"];
  return exports.loginAdmin(req, res);
};
