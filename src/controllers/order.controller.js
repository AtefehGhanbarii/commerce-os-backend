const orderService = require("../services/order.service");

// POST /api/orders
async function createOrder(req, res) {
  const order = await orderService.createOrder(req.user.id, req.body);

  return res.status(201).json({
    success: true,
    message: "سفارش با موفقیت ثبت شد.",
    data: order,
  });
}

// GET /api/orders
async function getUserOrders(req, res) {
  const result = await orderService.getUserOrders(req.user.id, req.query);

  return res.status(200).json({
    success: true,
    data: result.orders,
    pagination: result.pagination,
  });
}

// GET /api/orders/stats
async function getUserOrderStats(req, res) {
  const stats = await orderService.getUserOrderStats(req.user.id);

  return res.status(200).json({
    success: true,
    data: stats,
  });
}

// GET /api/orders/:id
async function getUserOrderById(req, res) {
  const order = await orderService.getUserOrderById(req.params.id, req.user.id);

  return res.status(200).json({
    success: true,
    data: order,
  });
}

// GET /api/orders/admin/all
async function getAllOrders(req, res) {
  const result = await orderService.getAllOrders(req.query);

  return res.status(200).json({
    success: true,
    data: result.orders,
    pagination: result.pagination,
  });
}

// GET /api/orders/admin/:id
async function getAdminOrderById(req, res) {
  const order = await orderService.getAdminOrderById(req.params.id);

  return res.status(200).json({
    success: true,
    data: order,
  });
}

// PATCH /api/orders/admin/:id/status
async function updateOrderStatus(req, res) {
  const order = await orderService.updateOrderStatus(req.params.id, req.body);

  return res.status(200).json({
    success: true,
    message: "وضعیت سفارش با موفقیت تغییر کرد.",
    data: order,
  });
}

module.exports = {
  createOrder,
  getUserOrders,
  getUserOrderStats,
  getUserOrderById,
  getAllOrders,
  getAdminOrderById,
  updateOrderStatus,
};
