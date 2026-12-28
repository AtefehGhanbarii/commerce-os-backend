const express = require("express");

const paymentController = require("../controllers/payment.controller");

const { authenticateToken } = require("../middlewares/auth.middleware");

const router = express.Router();

// Provider callbacks must be reachable without a customer session.
router.route("/callback/:provider")
  .get(paymentController.handleGatewayCallback)
  .post(paymentController.handleGatewayCallback);

router.use(authenticateToken);

router.post("/", paymentController.createPayment);
router.post("/verify", paymentController.verifyPayment);

module.exports = router;
