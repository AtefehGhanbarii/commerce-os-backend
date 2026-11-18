const express = require("express");

const productController = require("../controllers/product.controller");

const { authenticateToken } = require("../middlewares/auth.middleware");
const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();

// دریافت تمام محصولات (عمومی)
router.get("/", productController.getProducts);

// دریافت یک محصول با شناسه (عمومی)
router.get("/:id", productController.getProductById);

// ایجاد محصول (فقط مدیر)
router.post(
  "/",
  authenticateToken,
  authorizeAdmin,
  productController.createProduct
);

// ویرایش محصول (فقط مدیر)
router.put(
  "/:id",
  authenticateToken,
  authorizeAdmin,
  productController.updateProduct
);

// حذف محصول (فقط مدیر)
router.delete(
  "/:id",
  authenticateToken,
  authorizeAdmin,
  productController.deleteProduct
);

module.exports = router;