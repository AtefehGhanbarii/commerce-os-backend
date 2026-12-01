const express = require("express");

const paymentController = require("../controllers/payment.controller");

const { authenticateToken } = require("../middlewares/auth.middleware");

const router = express.Router();

router.use(authenticateToken);

router.post("/", paymentController.createPayment);
router.post("/verify", paymentController.verifyPayment);

module.exports = router;
