
const jwt = require("jsonwebtoken");
const prisma = require("../lib/prisma");
const { AUTH_COOKIE_NAME } = require("../config/auth-cookie");

async function authenticateToken(req, res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];

    if (!token) {
      return res.status(401).json({
        message: "لطفاً وارد حساب کاربری شوید.",
      });
    }

    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
      return res.status(500).json({
        message: "تنظیمات احراز هویت سرور کامل نیست.",
      });
    }

    const decoded = jwt.verify(token, jwtSecret);
    const userId = Number(decoded.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(401).json({
        message: "نشست معتبر نیست.",
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        tokenVersion: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        message: "کاربر موردنظر پیدا نشد.",
      });
    }

    if (decoded.ver !== user.tokenVersion) {
      return res.status(401).json({
        message: "نشست شما معتبر نیست. لطفاً دوباره وارد شوید.",
      });
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };

    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        message: "نشست شما منقضی شده است. لطفاً دوباره وارد شوید.",
      });
    }

    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        message: "نشست معتبر نیست.",
      });
    }

    next(error);
  }
}

module.exports = { authenticateToken };
