const reviewService = require("../services/review.service");

// ثبت نظر کاربر
async function createReview(req, res, next) {
  try {
    const review = await reviewService.createReview(
      req.params.id,
      req.user.id,
      req.body,
    );

    return res.status(201).json({
      success: true,
      message: "نظر شما ثبت شد و پس از تأیید مدیر نمایش داده می‌شود.",
      data: review,
    });
  } catch (error) {
    next(error);
  }
}

// ویرایش نظر کاربر
async function updateReview(req, res, next) {
  try {
    const review = await reviewService.updateReview(
      req.params.id,
      req.user.id,
      req.body,
    );

    return res.status(200).json({
      success: true,
      message: "نظر شما ویرایش شد و برای بررسی مجدد ارسال شد.",
      data: review,
    });
  } catch (error) {
    next(error);
  }
}

// دریافت نظرات تأییدشده یک محصول
async function getProductReviews(req, res, next) {
  try {
    const result = await reviewService.getProductReviews(
      req.params.id,
      req.query,
    );

    return res.status(200).json({
      success: true,
      data: result.reviews,
      summary: result.summary,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

// دریافت نظر ثبت‌شده توسط کاربر فعلی برای یک محصول
async function getMyProductReview(req, res, next) {
  try {
    const review = await reviewService.getMyProductReview(
      req.params.id,
      req.user.id,
    );

    return res.status(200).json({
      success: true,
      data: review,
    });
  } catch (error) {
    next(error);
  }
}

// دریافت نظرات در پنل مدیریت
async function getAdminReviews(req, res, next) {
  try {
    const result = await reviewService.getAdminReviews(req.query);

    return res.status(200).json({
      success: true,
      data: result.reviews,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

// تأیید یا رد نظر توسط مدیر
async function updateReviewStatus(req, res, next) {
  try {
    const review = await reviewService.updateReviewStatus(
      req.params.id,
      req.body.status,
    );

    return res.status(200).json({
      success: true,
      message: "وضعیت نظر با موفقیت تغییر کرد.",
      data: review,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createReview,
  updateReview,
  getProductReviews,
  getMyProductReview,
  getAdminReviews,
  updateReviewStatus,
};
