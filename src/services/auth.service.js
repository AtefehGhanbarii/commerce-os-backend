const prisma = require("../lib/prisma");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const otpService = require("./otp.service");
const { normalizeIranianPhone } = require("../utils/phone");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function createToken(user) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error("JWT_SECRET در تنظیمات سرور تعریف نشده است.");
  return jwt.sign({ sub: String(user.id), ver: user.tokenVersion }, jwtSecret, {
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  });
}

function toSafeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || null,
    role: user.role,
    createdAt: user.createdAt,
  };
}

async function registerUser(userData) {
  const name = userData.name.trim();
  const email = userData.email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) throw createError("این ایمیل قبلاً ثبت‌نام کرده است.", 409);
  const passwordHash = await bcrypt.hash(userData.password, 12);
  return prisma.user.create({
    data: { name, email, passwordHash },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });
}

async function loginUser(userData) {
  const identifier = userData.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: identifier } });
  if (!user || !user.passwordHash || !(await bcrypt.compare(userData.password, user.passwordHash))) {
    throw createError("ایمیل یا رمز عبور اشتباه است.", 401);
  }
  return { user: toSafeUser(user), token: createToken(user) };
}

async function loginWithPhonePassword(rawPhone, password) {
  const phone = normalizeIranianPhone(rawPhone);
  const user = phone ? await prisma.user.findUnique({ where: { phone } }) : null;
  if (!user || !user.phoneVerifiedAt || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    throw createError("شماره موبایل یا رمز عبور اشتباه است.", 401);
  }
  return { user: toSafeUser(user), token: createToken(user) };
}

async function requestPhoneOtp(phone, purpose = "LOGIN") {
  return otpService.requestOtp(phone, purpose);
}

async function verifyPhoneOtp(rawPhone, code, name) {
  const phone = await otpService.consumeOtp(rawPhone, code, "LOGIN");
  let user = await prisma.user.findUnique({ where: { phone } });

  if (user && !user.phoneVerifiedAt) {
    user = await prisma.user.update({ where: { id: user.id }, data: { phoneVerifiedAt: new Date() } });
  }

  if (!user) {
    user = await prisma.user.create({
      data: {
        phone,
        phoneVerifiedAt: new Date(),
        name: typeof name === "string" && name.trim() ? name.trim().slice(0, 100) : "کاربر جدید",
      },
    });
  }

  return { user: toSafeUser(user), token: createToken(user) };
}

async function resetPasswordWithOtp(rawPhone, code, newPassword) {
  const phone = await otpService.consumeOtp(rawPhone, code, "PASSWORD_RESET");
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user || !user.phoneVerifiedAt) throw createError("درخواست معتبر نیست.", 400);

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, tokenVersion: { increment: 1 } },
  });
  return { message: "رمز عبور با موفقیت تغییر کرد.", user: toSafeUser(updated) };
}

async function revokeUserSessions(userId) {
  await prisma.user.update({ where: { id: Number(userId) }, data: { tokenVersion: { increment: 1 } } });
}

async function getUserById(id) {
  return prisma.user.findUnique({
    where: { id: Number(id) },
    select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
  });
}

module.exports = {
  registerUser,
  loginUser,
  loginWithPhonePassword,
  requestPhoneOtp,
  verifyPhoneOtp,
  resetPasswordWithOtp,
  getUserById,
  revokeUserSessions,
};
