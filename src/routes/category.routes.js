const express = require("express");

const categoryController = require("../controllers/category.controller");

const { authenticateToken } = require("../middlewares/auth.middleware");

const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();

// Public routes
router.get("/", categoryController.getCategories);
router.get("/:id", categoryController.getCategoryById);

// Admin-only routes
router.post(
  "/",
  authenticateToken,
  authorizeAdmin,
  categoryController.createCategory,
);

router.put(
  "/:id",
  authenticateToken,
  authorizeAdmin,
  categoryController.updateCategory,
);

router.delete(
  "/:id",
  authenticateToken,
  authorizeAdmin,
  categoryController.deleteCategory,
);

module.exports = router;
