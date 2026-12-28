const gatewayConfigService = require("../services/payment-gateway-config.service");

async function getPaymentGateways(req, res, next) {
  try {
    const data = await gatewayConfigService.getAll();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

async function createPaymentGateway(req, res, next) {
  try {
    const data = await gatewayConfigService.create(req.body);
    return res.status(201).json({
      success: true,
      message: "درگاه پرداخت ایجاد شد.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function updatePaymentGateway(req, res, next) {
  try {
    const data = await gatewayConfigService.update(req.params.id, req.body);
    return res.status(200).json({
      success: true,
      message: "تنظیمات درگاه پرداخت به‌روزرسانی شد.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getPaymentGateways,
  createPaymentGateway,
  updatePaymentGateway,
};
