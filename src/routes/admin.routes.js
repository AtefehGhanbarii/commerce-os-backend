const express = require("express");

const adminController = require("../controllers/admin.controller");
const { authenticateToken } = require("../middlewares/auth.middleware");
const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();

// تمام APIهای این مسیر فقط برای کاربران ادمین قابل دسترسی هستند.
router.use(authenticateToken, authorizeAdmin);

router.get("/dashboard", adminController.getDashboard);
router.get("/customers", adminController.getCustomers);

module.exports = router;
