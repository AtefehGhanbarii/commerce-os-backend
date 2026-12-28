const express = require("express");
const adminController = require("../controllers/admin.controller");
const { authenticateToken } = require("../middlewares/auth.middleware");
const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();

router.use(authenticateToken, authorizeAdmin);

router.get("/dashboard", adminController.getDashboard);
router.get("/customers", adminController.getCustomers);
router.get("/customers/:id", adminController.getCustomerDetails);
router.get("/analytics", adminController.getAnalytics);
router.get("/payment-gateways", adminController.getPaymentGateways);
router.post("/payment-gateways", adminController.createPaymentGateway);
router.patch("/payment-gateways/:id", adminController.updatePaymentGateway);

module.exports = router;
