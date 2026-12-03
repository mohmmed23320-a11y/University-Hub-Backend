
const admin = (req, res, next) => {
  if (
    req.user &&
    ["admin", "super_admin", "department_admin"].includes(req.user.role)
  ) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: "Access denied. Admin privileges required.",
  });
};

module.exports = admin;
