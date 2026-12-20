function authorize(...allowedRoles) {
  const normalizedRoles = allowedRoles.map((role) => role.toLowerCase());
  return (req, res, next) => {
    if (!req.user || !normalizedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission to perform this action' });
    }
    return next();
  };
}

module.exports = authorize;