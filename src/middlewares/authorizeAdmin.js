
function authorizeAdmin(req, res, next) {
  // آیا کاربر احراز هویت شده است؟
  if (!req.user) {
    return res.status(401).json({
      message: "ابتدا وارد حساب کاربری شوید.",
    });
  }

  // آیا کاربر نقش مدیر دارد؟
  if (req.user.role !== "ADMIN") {
    return res.status(403).json({
      message: "شما اجازه دسترسی به این بخش را ندارید.",
    });
  }

  // کاربر مدیر است؛ اجازه ادامه درخواست را بده
  next();
}

module.exports = { authorizeAdmin };
