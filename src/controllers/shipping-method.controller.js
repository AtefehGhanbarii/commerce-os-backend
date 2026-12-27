const shippingService = require("../services/shipping-method.service");

async function getActive(req, res) {
  const data = await shippingService.getActiveShippingMethods();
  return res.status(200).json({ success: true, data });
}
async function getAdmin(req, res) {
  const data = await shippingService.getAdminShippingMethods();
  return res.status(200).json({ success: true, data });
}
async function create(req, res) {
  const data = await shippingService.createShippingMethod(req.body);
  return res.status(201).json({ success: true, message: "روش ارسال ایجاد شد.", data });
}
async function update(req, res) {
  const data = await shippingService.updateShippingMethod(req.params.id, req.body);
  return res.status(200).json({ success: true, message: "روش ارسال به‌روزرسانی شد.", data });
}
async function deactivate(req, res) {
  const data = await shippingService.deactivateShippingMethod(req.params.id);
  return res.status(200).json({ success: true, message: "روش ارسال غیرفعال شد.", data });
}
module.exports = { getActive, getAdmin, create, update, deactivate };
