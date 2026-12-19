const prisma = require("../lib/prisma");

const REVIEW_STATUSES = ["PENDING", "APPROVED", "REJECTED"];

const MAX_COMMENT_LENGTH = 2000;
const MAX_TITLE_LENGTH = 100;

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parsePositiveId(value, fieldName = "شناسه") {
  const id = Number(value);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw createError(`${fieldName} معتبر نیست.`);
  }

  return id;
}

function parsePagination(value, defaultValue, maxValue) {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return defaultValue;
  }

  return Math.min(parsed, maxValue);
}

// ============================================
// VALIDATE REVIEW DATA
// ============================================

function validateReviewData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw createError("اطلاعات نظر معتبر نیست.");
  }

  const { rating, title, comment } = data;

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw createError("امتیاز باید عددی بین ۱ تا ۵ باشد.");
  }

  if (
    title !== undefined &&
    title !== null &&
    (typeof title !== "string" || title.trim().length > MAX_TITLE_LENGTH)
  ) {
    throw createError("عنوان نظر معتبر نیست.");
  }

  if (
    typeof comment !== "string" ||
    comment.trim().length < 10 ||
    comment.trim().length > MAX_COMMENT_LENGTH
  ) {
    throw createError("متن نظر باید حداقل ۱۰ و حداکثر ۲۰۰۰ کاراکتر باشد.");
  }

  return {
    rating,
    title: title?.trim() || null,
    comment: comment.trim(),
  };
}

// ============================================
// CREATE REVIEW
// ============================================

async function createReview(productId, userId, data) {
  const id = parsePositiveId(productId, "شناسه محصول");
  const reviewData = validateReviewData(data);

  const product = await prisma.product.findFirst({
    where: {
      id,
      status: "PUBLISHED",
    },
    select: {
      id: true,
    },
  });

  if (!product) {
    throw createError("محصول موردنظر پیدا نشد.", 404);
  }

  const existingReview = await prisma.productReview.findUnique({
    where: {
      productId_userId: {
        productId: id,
        userId,
      },
    },
  });

  if (existingReview) {
    throw createError("شما قبلاً برای این محصول نظر ثبت کرده‌اید.", 409);
  }

  try {
    return await prisma.productReview.create({
      data: {
        productId: id,
        userId,
        ...reviewData,
        status: "PENDING",
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw createError("شما قبلاً برای این محصول نظر ثبت کرده‌اید.", 409);
    }

    throw error;
  }
}

// ============================================
// UPDATE OWN REVIEW
// ============================================

async function updateReview(productId, userId, data) {
  const id = parsePositiveId(productId, "شناسه محصول");
  const reviewData = validateReviewData(data);

  const existingReview = await prisma.productReview.findUnique({
    where: {
      productId_userId: {
        productId: id,
        userId,
      },
    },
  });

  if (!existingReview) {
    throw createError("نظر موردنظر پیدا نشد.", 404);
  }

  return prisma.productReview.update({
    where: {
      id: existingReview.id,
    },
    data: {
      ...reviewData,
      // نظر ویرایش‌شده باید دوباره توسط ادمین بررسی شود.
      status: "PENDING",
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });
}

// ============================================
// GET APPROVED PRODUCT REVIEWS
// ============================================

async function getProductReviews(productId, query = {}) {
  const id = parsePositiveId(productId, "شناسه محصول");

  const page = parsePagination(query.page, 1, 100000);
  const limit = parsePagination(query.limit, 10, 50);

  const product = await prisma.product.findFirst({
    where: {
      id,
      status: "PUBLISHED",
    },
    select: {
      id: true,
    },
  });

  if (!product) {
    throw createError("محصول موردنظر پیدا نشد.", 404);
  }

  const where = {
    productId: id,
    status: "APPROVED",
  };

  const [reviews, total, aggregate] = await prisma.$transaction([
    prisma.productReview.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),

    prisma.productReview.count({ where }),

    prisma.productReview.aggregate({
      where,
      _avg: {
        rating: true,
      },
      _count: {
        _all: true,
      },
    }),
  ]);

  return {
    reviews,
    summary: {
      averageRating: aggregate._avg.rating
        ? Number(aggregate._avg.rating.toFixed(1))
        : 0,
      totalReviews: aggregate._count._all,
    },
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ============================================
// GET CURRENT USER'S PRODUCT REVIEW
// ============================================

async function getMyProductReview(productId, userId) {
  const id = parsePositiveId(productId, "شناسه محصول");

  const product = await prisma.product.findFirst({
    where: {
      id,
      status: "PUBLISHED",
    },
    select: {
      id: true,
    },
  });

  if (!product) {
    throw createError("محصول موردنظر پیدا نشد.", 404);
  }

  return prisma.productReview.findUnique({
    where: {
      productId_userId: {
        productId: id,
        userId,
      },
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });
}

// ============================================
// GET ADMIN REVIEWS
// ============================================

async function getAdminReviews(query = {}) {
  const page = parsePagination(query.page, 1, 100000);
  const limit = parsePagination(query.limit, 20, 100);

  const status = query.status || "PENDING";

  if (!REVIEW_STATUSES.includes(status)) {
    throw createError("وضعیت نظر معتبر نیست.");
  }

  const where = { status };

  const [reviews, total] = await prisma.$transaction([
    prisma.productReview.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        product: {
          select: {
            id: true,
            title: true,
            slug: true,
          },
        },
      },
    }),

    prisma.productReview.count({ where }),
  ]);

  return {
    reviews,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ============================================
// UPDATE REVIEW STATUS (ADMIN)
// ============================================

async function updateReviewStatus(reviewId, status) {
  const id = parsePositiveId(reviewId, "شناسه نظر");

  if (!REVIEW_STATUSES.includes(status)) {
    throw createError("وضعیت درخواستی معتبر نیست.");
  }

  const existingReview = await prisma.productReview.findUnique({
    where: { id },
  });

  if (!existingReview) {
    throw createError("نظر موردنظر پیدا نشد.", 404);
  }

  return prisma.productReview.update({
    where: { id },
    data: { status },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      product: {
        select: {
          id: true,
          title: true,
          slug: true,
        },
      },
    },
  });
}

module.exports = {
  createReview,
  updateReview,
  getProductReviews,
  getMyProductReview,
  getAdminReviews,
  updateReviewStatus,
};
