const express = require("express");

const brandController = require("../controllers/brand.controller");

const { authenticateToken } = require("../middlewares/auth.middleware");
const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();

// Public routes
router.get("/", brandController.getBrands);
router.get("/:id", brandController.getBrandById);

// Admin-only routes
router.post(
  "/",
  authenticateToken,
  authorizeAdmin,
  brandController.createBrand,
);

router.put(
  "/:id",
  authenticateToken,
  authorizeAdmin,
  brandController.updateBrand,
);

router.delete(
  "/:id",
  authenticateToken,
  authorizeAdmin,
  brandController.deleteBrand,
);

module.exports = router;
