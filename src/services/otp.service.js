const crypto = require("node:crypto");
const prisma = require("../lib/prisma");
const smsService = require("./sms.service");
const { normalizeIranianPhone } = require("../utils/phone");

const OTP_TTL_MS = 2 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function getHashSecret() {
  const secret = process.env.OTP_HASH_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error("OTP_HASH_SECRET یا JWT_SECRET باید تنظیم شود.");
  return secret;
}

function hashCode(phone, code) {
  return crypto.createHmac("sha256", getHashSecret()).update(\`\${phone}:\${code}\`).digest("hex");
}

async function requestOtp(rawPhone, purpose = "LOGIN") {
  const phone = normalizeIranianPhone(rawPhone);
  if (!phone) throw createError("شماره موبایل معتبر نیست.");
  if (!["LOGIN", "PASSWORD_RESET"].includes(purpose)) throw createError("نوع درخواست معتبر نیست.");

  const existing = await prisma.phoneOtp.findUnique({ where: { phone } });
  const now = new Date();
  if (existing && now.getTime() - existing.lastSentAt.getTime() < RESEND_COOLDOWN_MS) {
    const retryAfter = Math.ceil((RESEND_COOLDOWN_MS - (now.getTime() - existing.lastSentAt.getTime())) / 1000);
    const error = createError("برای دریافت کد جدید کمی صبر کنید.", 429);
    error.retryAfter = retryAfter;
    throw error;
  }

  if (purpose === "PASSWORD_RESET") {
    const user = await prisma.user.findUnique({ where: { phone }, select: { id: true, phoneVerifiedAt: true } });
    if (!user || !user.phoneVerifiedAt) return { phone, expiresIn: OTP_TTL_MS / 1000, accepted: true };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashCode(phone, code);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  await prisma.phoneOtp.upsert({
    where: { phone },
    create: { phone, codeHash, purpose, expiresAt, attempts: 0, lastSentAt: now },
    update: { codeHash, purpose, expiresAt, attempts: 0, lastSentAt: now },
  });

  try {
    await smsService.sendVerificationCode(phone, code);
  } catch (error) {
    await prisma.phoneOtp.deleteMany({ where: { phone, codeHash } });
    throw error;
  }

  return {
    phone,
    expiresIn: OTP_TTL_MS / 1000,
    accepted: true,
    ...(process.env.NODE_ENV !== "production" && (process.env.SMS_PROVIDER || "mock") === "mock" ? { developmentCode: code } : {}),
  };
}

async function consumeOtp(rawPhone, rawCode, purpose = "LOGIN") {
  const phone = normalizeIranianPhone(rawPhone);
  const code = typeof rawCode === "string" ? rawCode.trim() : "";
  if (!phone || !/^\d{6}$/.test(code)) throw createError("شماره موبایل یا کد تأیید معتبر نیست.");

  const record = await prisma.phoneOtp.findUnique({ where: { phone } });
  if (!record || record.purpose !== purpose) throw createError("کد تأیید معتبر نیست یا منقضی شده است.", 401);
  if (record.expiresAt <= new Date()) {
    await prisma.phoneOtp.deleteMany({ where: { phone } });
    throw createError("مهلت کد تأیید به پایان رسیده است. کد جدید دریافت کنید.", 401);
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    await prisma.phoneOtp.deleteMany({ where: { phone } });
    throw createError("تعداد تلاش‌های ناموفق بیش از حد مجاز است. کد جدید دریافت کنید.", 429);
  }

  const expected = Buffer.from(record.codeHash, "hex");
  const actual = Buffer.from(hashCode(phone, code), "hex");
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    const attempts = record.attempts + 1;
    await prisma.phoneOtp.update({ where: { phone }, data: { attempts } });
    if (attempts >= MAX_ATTEMPTS) await prisma.phoneOtp.deleteMany({ where: { phone } });
    throw createError("کد تأیید صحیح نیست.", 401);
  }

  const consumed = await prisma.phoneOtp.deleteMany({ where: { phone, codeHash: record.codeHash, attempts: record.attempts } });
  if (consumed.count !== 1) throw createError("کد تأیید قبلاً استفاده شده است.", 401);
  return phone;
}

module.exports = { requestOtp, consumeOtp, OTP_TTL_MS, RESEND_COOLDOWN_MS, MAX_ATTEMPTS };
