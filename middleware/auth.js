import User from "../models/User.js";
import { verifyAccessToken } from "../services/authService.js";

/**
 * Verifies JWT access token and injects tenant-scoped filter into req.
 * Every downstream controller MUST use req.shopFilter / req.auth.shopId.
 */
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const payload = verifyAccessToken(token);
    const user = await User.findOne({ _id: payload.sub, deletedAt: null }).select(
      "_id shopId role phone name language"
    );
    if (!user) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }

    req.auth = {
      userId: user._id,
      shopId: user.shopId,
      role: user.role,
      phone: user.phone,
      name: user.name,
      language: user.language,
    };
    req.shopFilter = { shopId: user.shopId, deletedAt: null };
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
