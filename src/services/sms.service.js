async function sendVerificationCode(phone, code) {
  // Mock delivery is available only outside production. Production requires a real provider adapter.
  const provider = process.env.SMS_PROVIDER || "mock";
  if (process.env.NODE_ENV === "production" || provider !== "mock") {
    const error = new Error("سرویس ارسال پیامک هنوز پیکربندی نشده است.");
    error.statusCode = 503;
    throw error;
  }

  return { provider: "mock", phone, code };
}

module.exports = { sendVerificationCode };
