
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
};
