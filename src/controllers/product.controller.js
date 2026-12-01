const productService = require("../services/product.service");

const PRODUCT_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"];

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function validateOptionalStringFields(body, fields) {
  for (const field of fields) {
    if (
      body[field] !== undefined &&
      body[field] !== null &&
      typeof body[field] !== "string"
    ) {
      return false;
    }
  }

  return true;
}

function validateOptionalBooleanFields(body, fields) {
  for (const field of fields) {
    if (body[field] !== undefined && typeof body[field] !== "boolean") {
      return false;
    }
  }

  return true;
}

function validateOptionalWarrantyMonths(value) {
  return (
    value === undefined ||
    value === null ||
    (Number.isInteger(value) && value >= 0)
  );
}

// ============================================
// GET /api/products
// ============================================

async function getProducts(req, res, next) {
  try {
    const {
      page = "1",
      limit = "12",
      search,
      categoryId,
      brandId,
      minPrice,
      maxPrice,
      isFeatured,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    const parsedPage = Number(page);
    const parsedLimit = Number(limit);

    if (
      !Number.isInteger(parsedPage) ||
      parsedPage < 1 ||
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 100
    ) {
      return res.status(400).json({
        message: "مقادیر page یا limit معتبر نیستند.",
      });
    }

    const parsedCategoryId =
      categoryId !== undefined ? Number(categoryId) : undefined;

    const parsedBrandId = brandId !== undefined ? Number(brandId) : undefined;

    if (
      (categoryId !== undefined && !isPositiveInteger(parsedCategoryId)) ||
      (brandId !== undefined && !isPositiveInteger(parsedBrandId))
    ) {
      return res.status(400).json({
        message: "شناسه دسته‌بندی یا برند معتبر نیست.",
      });
    }

    const parsedMinPrice =
      minPrice !== undefined ? Number(minPrice) : undefined;

    const parsedMaxPrice =
      maxPrice !== undefined ? Number(maxPrice) : undefined;

    if (
      (minPrice !== undefined &&
        (minPrice === "" ||
          !Number.isSafeInteger(parsedMinPrice) ||
          parsedMinPrice < 0)) ||
      (maxPrice !== undefined &&
        (maxPrice === "" ||
          !Number.isSafeInteger(parsedMaxPrice) ||
          parsedMaxPrice < 0)) ||
      (parsedMinPrice !== undefined &&
        parsedMaxPrice !== undefined &&
        parsedMinPrice > parsedMaxPrice)
    ) {
      return res.status(400).json({
        message: "محدوده قیمت معتبر نیست.",
      });
    }

    if (
      search !== undefined &&
      (typeof search !== "string" || search.trim().length > 100)
    ) {
      return res.status(400).json({
        message: "عبارت جست‌وجو معتبر نیست.",
      });
    }

    const allowedSortFields = ["createdAt", "updatedAt", "title"];

    if (
      !allowedSortFields.includes(sortBy) ||
      !["asc", "desc"].includes(sortOrder)
    ) {
      return res.status(400).json({
        message: "پارامترهای مرتب‌سازی معتبر نیستند.",
      });
    }

    let parsedIsFeatured;

    if (isFeatured !== undefined) {
      if (isFeatured !== "true" && isFeatured !== "false") {
        return res.status(400).json({
          message: "مقدار isFeatured معتبر نیست.",
        });
      }

      parsedIsFeatured = isFeatured === "true";
    }

    const result = await productService.getProducts({
      page: parsedPage,
      limit: parsedLimit,
      search: search?.trim() || undefined,
      categoryId: parsedCategoryId,
      brandId: parsedBrandId,
      minPrice: parsedMinPrice,
      maxPrice: parsedMaxPrice,
      isFeatured: parsedIsFeatured,

      // کاربران عمومی فقط محصولات منتشرشده را می‌بینند.
      status: "PUBLISHED",

      sortBy,
      sortOrder,
    });

    return res.status(200).json({
      success: true,
      data: result.products,
      pagination: {
        ...result.pagination,
        hasNextPage: result.pagination.page < result.pagination.totalPages,
        hasPreviousPage: result.pagination.page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET /api/products/:id
// ============================================

async function getProductById(req, res, next) {
  try {
    const productId = Number(req.params.id);

    if (!isPositiveInteger(productId)) {
      return res.status(400).json({
        message: "شناسه محصول نامعتبر است.",
      });
    }

    const product = await productService.getProductById(productId);

    if (!product || product.status !== "PUBLISHED") {
      return res.status(404).json({
        message: "محصول موردنظر پیدا نشد.",
      });
    }

    return res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// POST /api/products
// ============================================

async function createProduct(req, res, next) {
  try {
    const productData = req.body;

    if (
      !productData ||
      typeof productData !== "object" ||
      Array.isArray(productData)
    ) {
      return res.status(400).json({
        message: "اطلاعات محصول معتبر نیست.",
      });
    }

    const {
      title,
      slug,
      categoryId,
      brandId,
      shortDescription,
      description,
      warrantyTitle,
      warrantyMonths,
      status,
      isFeatured,
      variants,
      options,
      images,
      specifications,
    } = productData;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof slug !== "string" ||
      !slug.trim() ||
      !isPositiveInteger(categoryId)
    ) {
      return res.status(400).json({
        message: "عنوان، نامک و شناسه دسته‌بندی معتبر و الزامی هستند.",
      });
    }

    if (
      brandId !== undefined &&
      brandId !== null &&
      !isPositiveInteger(brandId)
    ) {
      return res.status(400).json({
        message: "شناسه برند معتبر نیست.",
      });
    }

    if (
      !validateOptionalStringFields(productData, [
        "shortDescription",
        "description",
        "warrantyTitle",
      ]) ||
      !validateOptionalWarrantyMonths(warrantyMonths)
    ) {
      return res.status(400).json({
        message: "اطلاعات توضیحات یا گارانتی معتبر نیست.",
      });
    }

    if (!validateOptionalBooleanFields(productData, ["isFeatured"])) {
      return res.status(400).json({
        message: "مقدار isFeatured باید boolean باشد.",
      });
    }

    if (status !== undefined && !PRODUCT_STATUSES.includes(status)) {
      return res.status(400).json({
        message: "وضعیت محصول معتبر نیست.",
      });
    }

    if (!Array.isArray(variants) || variants.length === 0) {
      return res.status(400).json({
        message: "هر محصول باید حداقل یک تنوع داشته باشد.",
      });
    }

    for (const field of ["options", "images", "specifications"]) {
      if (
        productData[field] !== undefined &&
        !Array.isArray(productData[field])
      ) {
        return res.status(400).json({
          message: `فیلد ${field} باید آرایه باشد.`,
        });
      }
    }

    const product = await productService.createProduct(
      productData,
      req.user.id,
    );

    return res.status(201).json({
      success: true,
      message: "محصول با موفقیت ایجاد شد.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// PUT /api/products/:id
// ============================================

async function updateProduct(req, res, next) {
  try {
    const productId = Number(req.params.id);

    if (!isPositiveInteger(productId)) {
      return res.status(400).json({
        message: "شناسه محصول نامعتبر است.",
      });
    }

    const productData = req.body;

    if (
      !productData ||
      typeof productData !== "object" ||
      Array.isArray(productData) ||
      Object.keys(productData).length === 0
    ) {
      return res.status(400).json({
        message: "اطلاعاتی برای ویرایش ارسال نشده است.",
      });
    }

    if (
      !validateOptionalStringFields(productData, [
        "title",
        "slug",
        "shortDescription",
        "description",
        "warrantyTitle",
      ]) ||
      !validateOptionalBooleanFields(productData, ["isFeatured"]) ||
      !validateOptionalWarrantyMonths(productData.warrantyMonths)
    ) {
      return res.status(400).json({
        message: "اطلاعات ارسالی برای ویرایش معتبر نیست.",
      });
    }

    if (productData.title !== undefined && !productData.title.trim()) {
      return res.status(400).json({
        message: "عنوان محصول نمی‌تواند خالی باشد.",
      });
    }

    if (productData.slug !== undefined && !productData.slug.trim()) {
      return res.status(400).json({
        message: "نامک محصول نمی‌تواند خالی باشد.",
      });
    }

    if (
      productData.categoryId !== undefined &&
      !isPositiveInteger(productData.categoryId)
    ) {
      return res.status(400).json({
        message: "شناسه دسته‌بندی معتبر نیست.",
      });
    }

    if (
      productData.brandId !== undefined &&
      productData.brandId !== null &&
      !isPositiveInteger(productData.brandId)
    ) {
      return res.status(400).json({
        message: "شناسه برند معتبر نیست.",
      });
    }

    if (
      productData.status !== undefined &&
      !PRODUCT_STATUSES.includes(productData.status)
    ) {
      return res.status(400).json({
        message: "وضعیت محصول معتبر نیست.",
      });
    }

    const updatedProduct = await productService.updateProduct(
      productId,
      productData,
      req.user.id,
    );

    return res.status(200).json({
      success: true,
      message: "محصول با موفقیت ویرایش شد.",
      data: updatedProduct,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// DELETE /api/products/:id
// ============================================

async function deleteProduct(req, res, next) {
  try {
    const productId = Number(req.params.id);

    if (!isPositiveInteger(productId)) {
      return res.status(400).json({
        message: "شناسه محصول نامعتبر است.",
      });
    }

    const deletedProduct = await productService.deleteProduct(productId);

    return res.status(200).json({
      success: true,
      message: "محصول با موفقیت حذف شد.",
      data: deletedProduct,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
