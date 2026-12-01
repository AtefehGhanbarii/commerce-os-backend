const crypto = require("crypto");
const PaymentGateway = require("../contracts/payment-gateway.interface");

const TOKEN_TTL_MS = 15 * 60 * 1000;
const ALLOWED_OUTCOMES = ["SUCCESS", "FAILED", "CANCELLED"];

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function safeCompare(a, b) {
  const first = Buffer.from(a);
  const second = Buffer.from(b);

  return (
    first.length === second.length && crypto.timingSafeEqual(first, second)
  );
}

class MockGateway extends PaymentGateway {
  constructor({ config, credentials }) {
    super();

    if (config.environment !== "SANDBOX") {
      throw createError("Mock gateway فقط در محیط Sandbox مجاز است.", 500);
    }

    if (
      typeof credentials?.mockSecret !== "string" ||
      credentials.mockSecret.length < 32
    ) {
      throw createError("کلید Mock Gateway معتبر نیست.", 500);
    }

    this.config = config;
    this.secret = credentials.mockSecret;
  }

  sign(payload) {
    return crypto
      .createHmac("sha256", this.secret)
      .update(payload)
      .digest("base64url");
  }

  createToken(payload) {
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");

    return `${encoded}.${this.sign(encoded)}`;
  }

  verifyToken(token) {
    if (typeof token !== "string") {
      throw createError("توکن درگاه معتبر نیست.", 400);
    }

    const parts = token.split(".");

    if (parts.length !== 2) {
      throw createError("ساختار توکن درگاه معتبر نیست.", 400);
    }

    const [encoded, signature] = parts;

    if (!safeCompare(signature, this.sign(encoded))) {
      throw createError("امضای توکن درگاه معتبر نیست.", 401);
    }

    let payload;

    try {
      payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    } catch {
      throw createError("محتوای توکن معتبر نیست.", 400);
    }

    if (
      !payload.paymentId ||
      !payload.orderId ||
      !payload.amount ||
      !payload.expiresAt ||
      payload.expiresAt <= Date.now()
    ) {
      throw createError("توکن درگاه منقضی یا نامعتبر است.", 410);
    }

    return payload;
  }

  async createPayment({ payment, order, callbackUrl }) {
    if (
      !payment?.id ||
      !order?.id ||
      payment.orderId !== order.id ||
      payment.amount !== order.totalAmount
    ) {
      throw createError("اطلاعات پرداخت معتبر نیست.", 400);
    }

    const expiresAt = Math.min(
      Date.now() + TOKEN_TTL_MS,
      new Date(order.reservationExpiresAt).getTime(),
    );

    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw createError("مهلت رزرو سفارش به پایان رسیده است.", 409);
    }

    const token = this.createToken({
      paymentId: payment.id,
      orderId: order.id,
      amount: payment.amount,
      expiresAt,
      nonce: crypto.randomUUID(),
    });

    const redirectUrl = new URL(callbackUrl);

    redirectUrl.searchParams.set("token", token);
    redirectUrl.searchParams.set("paymentId", String(payment.id));

    return {
      provider: "MOCK",
      providerReference: `MOCK-${payment.id}`,
      redirectUrl: redirectUrl.toString(),
      token,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  async verifyPayment({ payment, order, callbackData }) {
    const payload = this.verifyToken(callbackData?.token);

    if (
      payload.paymentId !== payment.id ||
      payload.orderId !== order.id ||
      payload.amount !== payment.amount ||
      payment.orderId !== order.id
    ) {
      throw createError("اطلاعات توکن با پرداخت مطابقت ندارد.", 409);
    }

    const outcome = callbackData?.outcome;

    if (!ALLOWED_OUTCOMES.includes(outcome)) {
      throw createError("نتیجه شبیه‌سازی پرداخت معتبر نیست.", 400);
    }

    if (outcome !== "SUCCESS") {
      return {
        success: false,
        outcome,
      };
    }

    return {
      success: true,
      amount: payload.amount,
      transactionId: `MOCK-TXN-${crypto.randomUUID()}`,
      paidAt: new Date(),
    };
  }
}

module.exports = MockGateway;
