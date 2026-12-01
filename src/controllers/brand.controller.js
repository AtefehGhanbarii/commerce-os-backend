const brandService = require("../services/brand.service");

// Validate ID
function validateId(id) {
  const parsedId = Number(id);

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    const error = new Error("شناسه برند معتبر نیست.");
    error.statusCode = 400;
    throw error;
  }

  return parsedId;
}

// Get all brands
async function getBrands(req, res, next) {
  try {
    const includeInactive =
      req.query.includeInactive === "true" && req.user?.role === "ADMIN";

    const brands = await brandService.getBrands({
      includeInactive,
    });

    return res.status(200).json({
      success: true,
      data: brands,
    });
  } catch (error) {
    next(error);
  }
}

// Get one brand
async function getBrandById(req, res, next) {
  try {
    const id = validateId(req.params.id);

    const brand = await brandService.getBrandById(id);

    return res.status(200).json({
      success: true,
      data: brand,
    });
  } catch (error) {
    next(error);
  }
}

// Create brand
async function createBrand(req, res, next) {
  try {
    const { name, slug, description, logo, isActive } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof slug !== "string" ||
      !slug.trim()
    ) {
      const error = new Error("نام و شناسه یکتای برند الزامی هستند.");
      error.statusCode = 400;
      throw error;
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      const error = new Error("توضیحات برند باید متن باشد.");
      error.statusCode = 400;
      throw error;
    }

    if (logo !== undefined && logo !== null && typeof logo !== "string") {
      const error = new Error("آدرس لوگو باید متن باشد.");
      error.statusCode = 400;
      throw error;
    }

    if (isActive !== undefined && typeof isActive !== "boolean") {
      const error = new Error("وضعیت فعال بودن باید true یا false باشد.");
      error.statusCode = 400;
      throw error;
    }

    const brand = await brandService.createBrand({
      name: name.trim(),
      slug: slug.trim(),
      description: description?.trim(),
      logo: logo?.trim(),
      isActive,
    });

    return res.status(201).json({
      success: true,
      message: "برند با موفقیت ایجاد شد.",
      data: brand,
    });
  } catch (error) {
    next(error);
  }
}

// Update brand
async function updateBrand(req, res, next) {
  try {
    const id = validateId(req.params.id);

    const { name, slug, description, logo, isActive } = req.body;

    if (Object.keys(req.body).length === 0) {
      const error = new Error("حداقل یک فیلد برای ویرایش ارسال کنید.");
      error.statusCode = 400;
      throw error;
    }

    if (name !== undefined && (typeof name !== "string" || !name.trim())) {
      const error = new Error("نام برند معتبر نیست.");
      error.statusCode = 400;
      throw error;
    }

    if (slug !== undefined && (typeof slug !== "string" || !slug.trim())) {
      const error = new Error("شناسه یکتای برند معتبر نیست.");
      error.statusCode = 400;
      throw error;
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      const error = new Error("توضیحات برند باید متن باشد.");
      error.statusCode = 400;
      throw error;
    }

    if (logo !== undefined && logo !== null && typeof logo !== "string") {
      const error = new Error("آدرس لوگو باید متن باشد.");
      error.statusCode = 400;
      throw error;
    }

    if (isActive !== undefined && typeof isActive !== "boolean") {
      const error = new Error("وضعیت فعال بودن باید true یا false باشد.");
      error.statusCode = 400;
      throw error;
    }

    const brand = await brandService.updateBrand(id, {
      ...(name !== undefined && { name: name.trim() }),
      ...(slug !== undefined && { slug: slug.trim() }),
      ...(description !== undefined && {
        description: description?.trim() ?? null,
      }),
      ...(logo !== undefined && {
        logo: logo?.trim() ?? null,
      }),
      ...(isActive !== undefined && { isActive }),
    });

    return res.status(200).json({
      success: true,
      message: "برند با موفقیت ویرایش شد.",
      data: brand,
    });
  } catch (error) {
    next(error);
  }
}

// Delete brand
async function deleteBrand(req, res, next) {
  try {
    const id = validateId(req.params.id);

    await brandService.deleteBrand(id);

    return res.status(200).json({
      success: true,
      message: "برند با موفقیت حذف شد.",
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getBrands,
  getBrandById,
  createBrand,
  updateBrand,
  deleteBrand,
};
