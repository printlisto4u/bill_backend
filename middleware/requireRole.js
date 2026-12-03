export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth || !allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({
        error: "Permission denied. Only shop owner can perform this action.",
      });
    }
    next();
  };
}
