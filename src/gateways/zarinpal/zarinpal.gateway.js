const PaymentGateway = require("../contracts/payment-gateway.interface");

const SANDBOX_BASE_URL = "https://sandbox.zarinpal.com";
const PRODUCTION_API_BASE_URL = "https://api.zarinpal.com";
const PRODUCTION_PAYMENT_BASE_URL = "https://www.zarinpal.com";

function createError(message, statusCode = 502) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function isValidMerchantId(value) {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

function parseProviderCode(value) {
  const code = Number(value);
  return Number.isInteger(code) ? code : null;
}

class ZarinpalGateway extends PaymentGateway {
  constructor({ config, credentials }) {
    super();

    if (!["SANDBOX", "PRODUCTION"].includes(config?.environment)) {
      throw createError("محیط درگاه زرین‌پال معتبر نیست.", 500);
    }

    if (!isValidMerchantId(credentials?.merchantId)) {
      throw createError("شناسه پذیرنده زرین‌پال معتبر نیست.", 500);
    }

    if (typeof globalThis.fetch !== "function") {
      throw createError("نسخه Node.js از درخواست HTTP پشتیبانی نمی‌کند.", 500);
    }

    this.config = config;
    this.merchantId = credentials.merchantId;
    this.fetch = globalThis.fetch.bind(globalThis);

    this.apiBaseUrl =
      config.environment === "SANDBOX"
        ? SANDBOX_BASE_URL
        : PRODUCTION_API_BASE_URL;

    this.paymentBaseUrl =
      config.environment === "SANDBOX"
        ? SANDBOX_BASE_URL
        : PRODUCTION_PAYMENT_BASE_URL;
  }

  toRial(amountInToman) {
    if (
      !Number.isSafeInteger(amountInToman) ||
      amountInToman <= 0 ||
      !Number.isSafeInteger(amountInToman * 10)
    ) {
      throw createError("مبلغ سفارش برای ارسال به زرین‌پال معتبر نیست.", 400);
    }

    return amountInToman * 10;
  }

  async post(path, payload) {
    let response;

    try {
      response = await this.fetch(`${this.apiBaseUrl}/pg/v4/payment/${path}.json`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw createError("ارتباط با سرویس زرین‌پال برقرار نشد.", 502);
    }

    let result;

    try {
      result = await response.json();
    } catch {
      throw createError("پاسخ دریافتی از زرین‌پال قابل خواندن نیست.", 502);
    }

    if (!response.ok) {
      const providerMessage = result?.errors?.message;
      throw createError(
        typeof providerMessage === "string" && providerMessage.trim()
          ? `خطا از زرین‌پال: ${providerMessage}`
          : "درخواست به زرین‌پال ناموفق بود.",
        502,
      );
    }

    return result;
  }

  async createPayment({ payment, order, callbackUrl }) {
    if (
      !payment?.id ||
      !order?.id ||
      payment.orderId !== order.id ||
      payment.amount !== order.totalAmount
    ) {
      throw createError("اطلاعات سفارش برای ایجاد پرداخت معتبر نیست.", 400);
    }

    let callback;

    try {
      callback = new URL(callbackUrl);
    } catch {
      throw createError("آدرس بازگشت زرین‌پال معتبر نیست.", 400);
    }

    if (!["http:", "https:"].includes(callback.protocol)) {
      throw createError("پروتکل آدرس بازگشت زرین‌پال معتبر نیست.", 400);
    }

    const payload = {
      merchant_id: this.merchantId,
      amount: this.toRial(payment.amount),
      currency: "IRR",
      description: `پرداخت سفارش ${order.orderNumber || order.id}`.slice(0, 255),
      callback_url: callback.toString(),
      metadata: {
        mobile: order.phone || undefined,
      },
    };

    const result = await this.post("request", payload);
    const data = result?.data || {};
    const code = parseProviderCode(data.code);

    if (code !== 100 || typeof data.authority !== "string" || !data.authority.trim()) {
      const providerMessage = result?.errors?.message || data.message;
      throw createError(
        typeof providerMessage === "string" && providerMessage.trim()
          ? `زرین‌پال درخواست پرداخت را نپذیرفت: ${providerMessage}`
          : "ایجاد درخواست پرداخت در زرین‌پال ناموفق بود.",
        502,
      );
    }

    return {
      provider: "ZARINPAL",
      providerReference: data.authority,
      redirectUrl: `${this.paymentBaseUrl}/pg/StartPay/${encodeURIComponent(data.authority)}`,
    };
  }

  async verifyPayment({ payment, callbackData }) {
    const authority = callbackData?.Authority || callbackData?.authority;
    const status = callbackData?.Status || callbackData?.status;

    if (
      typeof payment?.authority !== "string" ||
      !payment.authority ||
      typeof authority !== "string" ||
      authority !== payment.authority
    ) {
      throw createError("شناسه بازگشتی با درخواست پرداخت مطابقت ندارد.", 409);
    }

    if (status !== "OK") {
      return {
        success: false,
        outcome: status === "NOK" ? "FAILED" : "CANCELLED",
      };
    }

    const result = await this.post("verify", {
      merchant_id: this.merchantId,
      amount: this.toRial(payment.amount),
      authority,
    });

    const data = result?.data || {};
    const code = parseProviderCode(data.code);

    // ZarinPal v4: 100 = verified now, 101 = verified previously.
    if (code !== 100 && code !== 101) {
      const providerMessage = result?.errors?.message || data.message;
      throw createError(
        typeof providerMessage === "string" && providerMessage.trim()
          ? `تأیید پرداخت توسط زرین‌پال انجام نشد: ${providerMessage}`
          : "زرین‌پال پرداخت را تأیید نکرد.",
        409,
      );
    }

    if (
      data.ref_id === undefined ||
      data.ref_id === null ||
      String(data.ref_id).trim() === ""
    ) {
      throw createError("شناسه مرجع معتبر از زرین‌پال دریافت نشد.", 502);
    }

    return {
      success: true,
      amount: payment.amount,
      transactionId: String(data.ref_id),
      paidAt: new Date(),
      alreadyVerified: code === 101,
      providerResponse: {
        code,
        fee: Number.isFinite(Number(data.fee)) ? Number(data.fee) : null,
        feeType: typeof data.fee_type === "string" ? data.fee_type : null,
      },
    };
  }
}

module.exports = ZarinpalGateway;
