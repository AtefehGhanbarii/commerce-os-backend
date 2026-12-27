const test = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../src/lib/prisma");
const smsService = require("../src/services/sms.service");
const otpService = require("../src/services/otp.service");

function createHarness() {
  const originals = {
    findUnique: prisma.phoneOtp.findUnique,
    upsert: prisma.phoneOtp.upsert,
    deleteMany: prisma.phoneOtp.deleteMany,
    update: prisma.phoneOtp.update,
    sendVerificationCode: smsService.sendVerificationCode,
    hashSecret: process.env.OTP_HASH_SECRET,
    jwtSecret: process.env.JWT_SECRET,
    nodeEnv: process.env.NODE_ENV,
    smsProvider: process.env.SMS_PROVIDER,
  };

  let record = null;
  prisma.phoneOtp.findUnique = async () => record;
  prisma.phoneOtp.upsert = async ({ create, update }) => {
    record = record
      ? { ...record, ...update }
      : { ...create };
    return record;
  };
  prisma.phoneOtp.deleteMany = async ({ where } = {}) => {
    if (!where || !record) return { count: 0 };
    const matches = Object.entries(where).every(([key, value]) => record[key] === value);
    if (!matches) return { count: 0 };
    record = null;
    return { count: 1 };
  };
  prisma.phoneOtp.update = async ({ data }) => {
    record = { ...record, ...data };
    return record;
  };

  process.env.OTP_HASH_SECRET = "test-otp-secret";
  process.env.NODE_ENV = "test";
  process.env.SMS_PROVIDER = "mock";
  smsService.sendVerificationCode = async () => ({ provider: "mock", accepted: true });

  return {
    get record() {
      return record;
    },
    setSmsSender(sender) {
      smsService.sendVerificationCode = sender;
    },
    restore() {
      prisma.phoneOtp.findUnique = originals.findUnique;
      prisma.phoneOtp.upsert = originals.upsert;
      prisma.phoneOtp.deleteMany = originals.deleteMany;
      prisma.phoneOtp.update = originals.update;
      smsService.sendVerificationCode = originals.sendVerificationCode;

      for (const [key, value] of [
        ["OTP_HASH_SECRET", originals.hashSecret],
        ["JWT_SECRET", originals.jwtSecret],
        ["NODE_ENV", originals.nodeEnv],
        ["SMS_PROVIDER", originals.smsProvider],
      ]) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
}

test("درخواست کد، کد شش‌رقمی برمی‌گرداند اما فقط هش آن را ذخیره می‌کند", async () => {
  const h = createHarness();
  try {
    const result = await otpService.requestOtp("09123456789");

    assert.match(result.developmentCode, /^\d{6}$/);
    assert.equal(result.phone, "+989123456789");
    assert.equal(result.expiresIn, 120);
    assert.notEqual(h.record.codeHash, result.developmentCode);
    assert.match(h.record.codeHash, /^[a-f0-9]{64}$/);
    assert.equal(h.record.purpose, "LOGIN");
    assert.equal(h.record.attempts, 0);
  } finally {
    h.restore();
  }
});

test("کد صحیح فقط یک بار قابل استفاده است", async () => {
  const h = createHarness();
  try {
    const requested = await otpService.requestOtp("09123456789");
    const phone = await otpService.consumeOtp("09123456789", requested.developmentCode);

    assert.equal(phone, "+989123456789");
    assert.equal(h.record, null);

    await assert.rejects(
      otpService.consumeOtp("09123456789", requested.developmentCode),
      (error) => error.statusCode === 401,
    );
  } finally {
    h.restore();
  }
});

test("کد اشتباه تعداد تلاش‌های ناموفق را افزایش می‌دهد", async () => {
  const h = createHarness();
  try {
    await otpService.requestOtp("09123456789");

    await assert.rejects(
      otpService.consumeOtp("09123456789", "000000"),
      (error) => error.statusCode === 401 && error.message === "کد تأیید صحیح نیست.",
    );

    assert.equal(h.record.attempts, 1);
  } finally {
    h.restore();
  }
});

test("ارسال مجدد در بازه محدودیت زمانی با خطای 429 رد می‌شود", async () => {
  const h = createHarness();
  try {
    await otpService.requestOtp("09123456789");

    await assert.rejects(
      otpService.requestOtp("09123456789"),
      (error) => error.statusCode === 429 && error.retryAfter > 0,
    );
  } finally {
    h.restore();
  }
});

test("در صورت شکست سرویس پیامکی، کد ذخیره‌شده پاک می‌شود", async () => {
  const h = createHarness();
  try {
    h.setSmsSender(async () => {
      const error = new Error("SMS provider failed");
      error.statusCode = 502;
      throw error;
    });

    await assert.rejects(otpService.requestOtp("09123456789"), /SMS provider failed/);
    assert.equal(h.record, null);
  } finally {
    h.restore();
  }
});

test("شماره موبایل نامعتبر پذیرفته نمی‌شود", async () => {
  const h = createHarness();
  try {
    await assert.rejects(
      otpService.requestOtp("12345"),
      (error) => error.statusCode === 400,
    );
    assert.equal(h.record, null);
  } finally {
    h.restore();
  }
});

test("کد منقضی‌شده قابل استفاده نیست و از ذخیره حذف می‌شود", async () => {
  const h = createHarness();
  try {
    const requested = await otpService.requestOtp("09123456789");
    h.record.expiresAt = new Date(Date.now() - 1000);

    await assert.rejects(
      otpService.consumeOtp("09123456789", requested.developmentCode),
      (error) => error.statusCode === 401 && /مهلت کد/.test(error.message),
    );
    assert.equal(h.record, null);
  } finally {
    h.restore();
  }
});

test("کد با هدف متفاوت برای ورود پذیرفته نمی‌شود", async () => {
  const h = createHarness();
  const originalFindUser = prisma.user.findUnique;
  try {
    prisma.user.findUnique = async () => ({ id: 1, phoneVerifiedAt: new Date() });
    const requested = await otpService.requestOtp("09123456789", "PASSWORD_RESET");

    await assert.rejects(
      otpService.consumeOtp("09123456789", requested.developmentCode, "LOGIN"),
      (error) => error.statusCode === 401,
    );
    assert.ok(h.record);
  } finally {
    prisma.user.findUnique = originalFindUser;
    h.restore();
  }
});

test("پس از پنج کد اشتباه، کد قبلی حذف می‌شود", async () => {
  const h = createHarness();
  try {
    await otpService.requestOtp("09123456789");

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await assert.rejects(
        otpService.consumeOtp("09123456789", "000000"),
        (error) => error.statusCode === 401 || error.statusCode === 429,
      );
    }
    assert.equal(h.record, null);
  } finally {
    h.restore();
  }
});

test("درخواست کد بازیابی برای شماره ثبت‌نشده کد ایجاد یا ارسال نمی‌کند", async () => {
  const h = createHarness();
  const originalFindUser = prisma.user.findUnique;
  let smsCalled = false;
  try {
    prisma.user.findUnique = async () => null;
    h.setSmsSender(async () => { smsCalled = true; });

    const result = await otpService.requestOtp("09123456789", "PASSWORD_RESET");

    assert.equal(result.accepted, true);
    assert.equal(result.developmentCode, undefined);
    assert.equal(h.record, null);
    assert.equal(smsCalled, false);
  } finally {
    prisma.user.findUnique = originalFindUser;
    h.restore();
  }
});
