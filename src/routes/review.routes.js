const express = require("express");

const reviewController = require("../controllers/review.controller");
const { authenticateToken } = require("../middlewares/auth.middleware");
const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();

// تمام مسیرهای مدیریت نظرات فقط برای مدیر
router.use(authenticateToken, authorizeAdmin);

// دریافت نظرات با امکان فیلتر وضعیت
router.get("/admin", reviewController.getAdminReviews);

// تأیید یا رد نظر
router.patch("/admin/:id/status", reviewController.updateReviewStatus);

module.exports = router;
