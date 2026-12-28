
const paymentService = require("../services/payment-container");

function getMockCallbackUrl() {
  const clientUrl = process.env.CLIENT_URL;

  if (!clientUrl) {
    const error = new Error("CLIENT_URL تنظیم نشده است.");
    error.statusCode = 500;
    throw error;
  }

  return new URL("/mock-gateway/checkout", clientUrl).toString();
}

async function createPayment(req, res, next) {
  try {
    const result = await paymentService.createPayment({
      userId: req.user.id,
      orderId: req.body.orderId,
      callbackUrl: getMockCallbackUrl(),
      providerCallbackUrl: process.env.API_URL
        ? new URL("/api/payments/callback/", process.env.API_URL).toString()
        : null,
    });

    return res.status(201).json({
      success: true,
      message: "درخواست پرداخت ایجاد شد.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

async function handleGatewayCallback(req, res, next) {
  try {
    const provider = String(req.params.provider || "").toUpperCase();

    if (!/^[A-Z0-9_]+$/.test(provider)) {
      const error = new Error("شناسه درگاه معتبر نیست.");
      error.statusCode = 400;
      throw error;
    }

    const callbackData = {
      ...req.query,
      ...(req.body && typeof req.body === "object" ? req.body : {}),
    };
    const paymentId = callbackData.paymentId;
    delete callbackData.paymentId;

    const result = await paymentService.verifyPayment({
      paymentId,
      callbackData,
      expectedProvider: provider,
    });

    const clientUrl = process.env.CLIENT_URL;

    if (!clientUrl) {
      const error = new Error("CLIENT_URL تنظیم نشده است.");
      error.statusCode = 500;
      throw error;
    }

    const paymentStatus = result.success
      ? "success"
      : result.requiresReconciliation
        ? "review"
        : "failed";

    const redirectUrl = new URL("/account/orders", clientUrl);
    redirectUrl.searchParams.set("paymentStatus", paymentStatus);

    const orderId = result.payment?.orderId;

    if (orderId) {
      redirectUrl.searchParams.set("orderId", String(orderId));
    }

    return res.redirect(303, redirectUrl.toString());
  } catch (error) {
    next(error);
  }
}

async function verifyPayment(req, res, next) {
  try {
    const result = await paymentService.verifyPayment({
      paymentId: req.body.paymentId,
      callbackData: {
        token: req.body.token,
        outcome: req.body.outcome,
      },
      userId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: result.success
        ? "پرداخت با موفقیت تأیید شد."
        : "پرداخت موفق نبود.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createPayment,
  verifyPayment,
  handleGatewayCallback,
};
