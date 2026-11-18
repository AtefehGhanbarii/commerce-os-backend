
const prisma = require("../lib/prisma");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ثبت‌نام کاربر جدید
async function registerUser(userData) {
  const name = userData.name.trim();
  const email = userData.email.trim().toLowerCase();

  // بررسی تکراری نبودن ایمیل
  const existingUser = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (existingUser) {
    const error = new Error("این ایمیل قبلاً ثبت‌نام کرده است.");
    error.statusCode = 409;
    throw error;
  }

  // هش کردن رمز عبور
  const passwordHash = await bcrypt.hash(userData.password, 12);

  // ایجاد کاربر در دیتابیس
  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  return user;
}

// ورود کاربر
async function loginUser(userData) {
  const email = userData.email.trim().toLowerCase();

  // پیدا کردن کاربر با ایمیل
  const user = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  // بررسی وجود کاربر
  if (!user) {
    const error = new Error("ایمیل یا رمز عبور اشتباه است.");
    error.statusCode = 401;
    throw error;
  }

  // مقایسه رمز عبور با هش ذخیره‌شده
  const isPasswordValid = await bcrypt.compare(
    userData.password,
    user.passwordHash,
  );

  if (!isPasswordValid) {
    const error = new Error("ایمیل یا رمز عبور اشتباه است.");
    error.statusCode = 401;
    throw error;
  }

  // بررسی تنظیم بودن Secret
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET در تنظیمات سرور تعریف نشده است.");
  }

  // تولید JWT

const token = jwt.sign(
  {
    sub: String(user.id),
    ver: user.tokenVersion,
  },
  jwtSecret,
  {
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  },
);

  // اطلاعات عمومی کاربر
  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };

  return {
    user: safeUser,
    token,
  };
}

// ابطال تمام نشست‌های فعال کاربر
async function revokeUserSessions(userId) {
  await prisma.user.update({
    where: {
      id: Number(userId),
    },
    data: {
      tokenVersion: {
        increment: 1,
      },
    },
  });
}

// دریافت اطلاعات کاربر با شناسه
async function getUserById(id) {
  const user = await prisma.user.findUnique({
    where: {
      id: Number(id),
    },
    select: {
      id: true,
      name: true,
      email: true,
       role: true,
      createdAt: true,
    },
  });

  return user;
}

module.exports = {
  registerUser,
  loginUser,
  getUserById,
  revokeUserSessions,
};
