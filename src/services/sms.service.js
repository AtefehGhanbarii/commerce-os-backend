const { normalizeIranianPhone } = require("../utils/phone");

function createSmsError(message = "ارسال پیامک با خطا مواجه شد.") {
  const error = new Error(message);
  error.statusCode = 502;
  return error;
}

async function sendWithKavenegar(phone, code) {
  const apiKey = process.env.KAVENEGAR_API_KEY;
  const template = process.env.KAVENEGAR_VERIFY_TEMPLATE;

  if (!apiKey || !template) {
    const error = new Error("تنظیمات سرویس پیامکی کامل نیست.");
    error.statusCode = 503;
    throw error;
  }

  const normalizedPhone = normalizeIranianPhone(phone);
  if (!normalizedPhone) {
    const error = new Error("شماره موبایل برای ارسال پیامک معتبر نیست.");
    error.statusCode = 400;
    throw error;
  }

  const receptor = `0${normalizedPhone.slice(3)}`;
  const url = new URL(
    `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/verify/lookup.json`,
  );
  url.searchParams.set("receptor", receptor);
  url.searchParams.set("token", code);
  url.searchParams.set("template", template);
  url.searchParams.set("type", "sms");

  let response;
  try {
    response = await fetch(url, { method: "GET", signal: AbortSignal.timeout(10000) });
  } catch {
    throw createSmsError("ارتباط با سرویس پیامکی برقرار نشد.");
  }

  if (!response.ok) throw createSmsError();

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw createSmsError("پاسخ سرویس پیامکی معتبر نیست.");
  }

  if (payload?.return?.status !== 200) {
    // Do not expose provider details or credentials to the client.
    throw createSmsError();
  }

  return { provider: "kavenegar", accepted: true };
}

async function sendVerificationCode(phone, code) {
  const provider = process.env.SMS_PROVIDER || "mock";

  if (provider === "mock") {
    if (process.env.NODE_ENV === "production") {
      const error = new Error("ارسال پیامک آزمایشی در محیط تولید مجاز نیست.");
      error.statusCode = 503;
      throw error;
    }
    return { provider: "mock", accepted: true };
  }

  if (provider === "kavenegar") {
    return sendWithKavenegar(phone, code);
  }

  const error = new Error("ارائه‌دهنده پیامک پشتیبانی نمی‌شود.");
  error.statusCode = 503;
  throw error;
}

module.exports = { sendVerificationCode };
