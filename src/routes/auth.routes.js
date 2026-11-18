
const express = require("express");

const authController = require("../controllers/auth.controller");
const {
  authenticateToken,
} = require("../middlewares/auth.middleware");

const router = express.Router();

// مسیرهای عمومی
router.post("/register", authController.register);
router.post("/login", authController.login);

// مسیر محافظت‌شده
router.get("/me", authenticateToken, authController.getMe);
router.post("/logout", authenticateToken, authController.logout);

module.exports = router;
