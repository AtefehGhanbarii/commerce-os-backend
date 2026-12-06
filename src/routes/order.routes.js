const express = require("express");

const { authenticateToken } = require("../middlewares/auth.middleware");

const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const orderController = require("../controllers/order.controller");

const router = express.Router();

// All order routes require authentication
router.use(authenticateToken);

// Customer routes
router.post("/", orderController.createOrder);
router.get("/", orderController.getUserOrders);
router.get("/stats", orderController.getUserOrderStats);
router.get("/:id", orderController.getUserOrderById);

// Admin routes
router.get("/admin/all", authorizeAdmin, orderController.getAllOrders);

router.get("/admin/:id", authorizeAdmin, orderController.getAdminOrderById);

router.patch(
  "/admin/:id/status",
  authorizeAdmin,
  orderController.updateOrderStatus,
);

module.exports = router;
