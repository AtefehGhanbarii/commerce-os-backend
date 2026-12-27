async function sendVerificationCode(phone, code) {
  // Mock delivery is intentionally limited to non-production environments.
  if (process.env.NODE_ENV === "production") {
    const error = new Error("سرویس ارسال پیامک هنوز پیکربندی نشده است.");
    error.statusCode = 503;
    throw error;
  }

  if (process.env.SMS_PROVIDER !== "mock") {
    const error = new Error("برای ارسال پیامک، SMS_PROVIDER=mock را در محیط توسعه تنظیم کنید.");
    error.statusCode = 503;
    throw error;
  }

  return { provider: "mock", phone, code };
}

module.exports = { sendVerificationCode };
