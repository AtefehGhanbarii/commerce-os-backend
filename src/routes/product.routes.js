const express = require("express");

const productController = require("../controllers/product.controller");
const productImageController = require("../controllers/productImage.controller");

const {
  uploadProductImage,
} = require("../middlewares/productUpload.middleware");

const { authenticateToken } = require("../middlewares/auth.middleware");
const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();

// ============================================
// PUBLIC ROUTES
// ============================================

// دریافت محصولات منتشرشده
router.get("/", productController.getProducts);

// دریافت جزئیات محصول منتشرشده
router.get("/:id", productController.getProductById);

// ============================================
// ADMIN ROUTES
// ============================================

// آپلود تصویر محصول
// این مسیر باید قبل از مسیرهای پارامتری مثل /:id قرار بگیرد.
router.post(
  "/upload-image",
  authenticateToken,
  authorizeAdmin,
  uploadProductImage,
  productImageController.uploadProductImage,
);

// حذف تصویر آپلودشده و استفاده‌نشده
router.delete(
  "/upload-image/:filename",
  authenticateToken,
  authorizeAdmin,
  productImageController.deleteProductImage,
);

// ایجاد محصول
router.post(
  "/",
  authenticateToken,
  authorizeAdmin,
  productController.createProduct,
);

// ویرایش اطلاعات محصول
router.put(
  "/:id",
  authenticateToken,
  authorizeAdmin,
  productController.updateProduct,
);

// حذف محصول
router.delete(
  "/:id",
  authenticateToken,
  authorizeAdmin,
  productController.deleteProduct,
);

module.exports = router;
