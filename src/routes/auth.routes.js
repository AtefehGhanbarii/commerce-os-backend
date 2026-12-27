const express = require("express");

const authController = require("../controllers/auth.controller");
const { authenticateToken } = require("../middlewares/auth.middleware");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/otp/request", authController.requestOtp);
router.post("/otp/verify", authController.verifyOtp);
router.post("/password/forgot", authController.requestPasswordReset);
router.post("/password/reset", authController.resetPassword);

router.get("/me", authenticateToken, authController.getMe);
router.post("/logout", authenticateToken, authController.logout);

module.exports = router;
