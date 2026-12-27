const adminDashboardService = require("../services/admin-dashboard.service");
const customerService = require("../services/customer.service");
const analyticsService = require("../services/analytics.service");
const prisma = require("../lib/prisma");
const { createPaymentGatewayAdminService } = require("../services/payment-gateway-admin.service");

const paymentGatewayAdminService = createPaymentGatewayAdminService({ prisma });

async function getDashboard(req, res, next) {
  try {
    const dashboard = await adminDashboardService.getDashboardSummary();
    return res.status(200).json({ success: true, data: dashboard });
  } catch (error) { next(error); }
}

async function getCustomers(req, res, next) {
  try {
    const result = await customerService.getCustomers(req.query);
    return res.status(200).json({ success: true, data: result.customers, pagination: result.pagination });
  } catch (error) { next(error); }
}

async function getCustomerDetails(req, res, next) {
  try {
    const result = await customerService.getCustomerDetails(req.params.id, req.query);
    return res.status(200).json({ success: true, data: result });
  } catch (error) { next(error); }
}

async function getAnalytics(req, res, next) {
  try {
    const result = await analyticsService.getAnalytics(req.query);
    return res.status(200).json({ success: true, data: result });
  } catch (error) { next(error); }
}

async function getPaymentGateways(req, res, next) {
  try {
    const data = await paymentGatewayAdminService.list();
    return res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
}

async function createPaymentGateway(req, res, next) {
  try {
    const data = await paymentGatewayAdminService.create(req.body);
    return res.status(201).json({ success: true, message: "درگاه پرداخت ایجاد شد.", data });
  } catch (error) { next(error); }
}

async function updatePaymentGateway(req, res, next) {
  try {
    const data = await paymentGatewayAdminService.update(req.params.id, req.body);
    return res.status(200).json({ success: true, message: "تنظیمات درگاه به‌روزرسانی شد.", data });
  } catch (error) { next(error); }
}

module.exports = {
  getDashboard,
  getCustomers,
  getAnalytics,
  getCustomerDetails,
  getPaymentGateways,
  createPaymentGateway,
  updatePaymentGateway,
};
