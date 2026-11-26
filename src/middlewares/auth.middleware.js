import User from "../models/user.model.js";
import { auth } from "../lib/auth.js";

// Verify tokens with Better Auth's own server-only endpoint. It reads the
// current JWKS from our database and enforces the configured client origin as
// the JWT issuer/audience. Nothing here trusts the request Host or forwarded
// headers, which would otherwise allow token forgery and SSRF.
export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized. Token is required.",
      });
    }

    const token = authHeader.split(" ")[1];
    const result = await auth.api.verifyJWT({ body: { token } });
    const payload = result?.payload;

    if (!payload?.sub) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token.",
      });
    }

    // Role and blocked status always come from the database, so role changes
    // and blocking take effect immediately even when an old token is valid.
    const user = await User.findById(payload.sub)
      .select("name email role isBlocked")
      .lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Account no longer exists.",
      });
    }

    req.user = {
      id: payload.sub,
      name: user.name,
      email: user.email,
      role: user.role || "customer",
      isBlocked: Boolean(user.isBlocked),
    };

    if (req.user.isBlocked === true) {
      return res.status(403).json({
        success: false,
        code: "USER_BLOCKED",
        message: "Your account has been blocked.",
      });
    }

    next();
  } catch (error) {
    console.error("Token verification failed:", error);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired token.",
    });
  }
};

// Check user roles
export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Forbidden. You do not have permission.",
      });
    }

    next();
  };
};
