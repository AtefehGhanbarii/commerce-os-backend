const express = require("express");

const inventoryController = require("../controllers/inventory.controller");

const { authenticateToken } = require("../middlewares/auth.middleware");
const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();

// تمام مسیرهای مدیریت موجودی فقط برای ادمین
router.use(authenticateToken, authorizeAdmin);

// گزارش کلی موجودی
router.get("/summary", inventoryController.getInventorySummary);

// تاریخچه گردش موجودی
router.get("/movements", inventoryController.getInventoryMovements);

// ثبت تغییر موجودی یک تنوع محصول
router.post(
  "/variants/:variantId/movements",
  inventoryController.updateInventory,
);

module.exports = router;
