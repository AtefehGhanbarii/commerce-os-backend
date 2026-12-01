const categoryService = require("../services/category.service");

// GET /api/categories
const getCategories = async (req, res, next) => {
  try {
    // Only admins can request inactive categories
    const includeInactive =
      req.query.includeInactive === "true" && req.user?.role === "ADMIN";

    const categories = await categoryService.getCategories({
      includeInactive,
    });

    return res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/categories/:id
const getCategoryById = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "شناسه دسته‌بندی معتبر نیست.",
      });
    }

    const category = await categoryService.getCategoryById(id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "دسته‌بندی موردنظر پیدا نشد.",
      });
    }

    return res.status(200).json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/categories
const createCategory = async (req, res, next) => {
  try {
    const { name, slug, description, parentId, sortOrder, isActive } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof slug !== "string" ||
      !slug.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "نام و شناسه متنی (slug) دسته‌بندی الزامی است.",
      });
    }

    if (
      parentId !== undefined &&
      parentId !== null &&
      (!Number.isInteger(parentId) || parentId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "شناسه دسته‌بندی والد معتبر نیست.",
      });
    }

    if (
      sortOrder !== undefined &&
      (!Number.isInteger(sortOrder) || sortOrder < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "ترتیب نمایش باید یک عدد صحیح نامنفی باشد.",
      });
    }

    if (isActive !== undefined && typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "وضعیت فعال بودن باید مقدار بولی باشد.",
      });
    }

    const category = await categoryService.createCategory({
      name: name.trim(),
      slug: slug.trim(),
      description,
      parentId,
      sortOrder,
      isActive,
    });

    return res.status(201).json({
      success: true,
      message: "دسته‌بندی با موفقیت ایجاد شد.",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/categories/:id
const updateCategory = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "شناسه دسته‌بندی معتبر نیست.",
      });
    }

    const { name, slug, description, parentId, sortOrder, isActive } = req.body;

    if (Object.keys(req.body).length === 0) {
      return res.status(400).json({
        success: false,
        message: "حداقل یک فیلد برای ویرایش ارسال کنید.",
      });
    }

    if (name !== undefined && (typeof name !== "string" || !name.trim())) {
      return res.status(400).json({
        success: false,
        message: "نام دسته‌بندی معتبر نیست.",
      });
    }

    if (slug !== undefined && (typeof slug !== "string" || !slug.trim())) {
      return res.status(400).json({
        success: false,
        message: "شناسه متنی (slug) معتبر نیست.",
      });
    }

    if (
      parentId !== undefined &&
      parentId !== null &&
      (!Number.isInteger(parentId) || parentId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "شناسه دسته‌بندی والد معتبر نیست.",
      });
    }

    if (
      sortOrder !== undefined &&
      (!Number.isInteger(sortOrder) || sortOrder < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "ترتیب نمایش باید یک عدد صحیح نامنفی باشد.",
      });
    }

    if (isActive !== undefined && typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "وضعیت فعال بودن باید مقدار بولی باشد.",
      });
    }

    const category = await categoryService.updateCategory(id, {
      ...(name !== undefined && { name: name.trim() }),
      ...(slug !== undefined && { slug: slug.trim() }),
      ...(description !== undefined && { description }),
      ...(parentId !== undefined && { parentId }),
      ...(sortOrder !== undefined && { sortOrder }),
      ...(isActive !== undefined && { isActive }),
    });

    return res.status(200).json({
      success: true,
      message: "دسته‌بندی با موفقیت ویرایش شد.",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/categories/:id
const deleteCategory = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "شناسه دسته‌بندی معتبر نیست.",
      });
    }

    await categoryService.deleteCategory(id);

    return res.status(200).json({
      success: true,
      message: "دسته‌بندی با موفقیت حذف شد.",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
};
