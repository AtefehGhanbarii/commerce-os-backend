const prisma = require("../lib/prisma");

// Helper: create an error with HTTP status code
const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Get all categories as a hierarchical tree
const getCategories = async ({ includeInactive = false } = {}) => {
  const where = includeInactive ? {} : { isActive: true };

  const categories = await prisma.category.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isActive: true,
      sortOrder: true,
      parentId: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const categoryMap = new Map();

  categories.forEach((category) => {
    categoryMap.set(category.id, {
      ...category,
      children: [],
    });
  });

  const rootCategories = [];

  categoryMap.forEach((category) => {
    if (category.parentId === null) {
      rootCategories.push(category);
      return;
    }

    const parent = categoryMap.get(category.parentId);

    if (parent) {
      parent.children.push(category);
    }
  });

  return rootCategories;
};

// Get one category by ID
const getCategoryById = async (id) => {
  const category = await prisma.category.findUnique({
    where: { id },
    include: {
      parent: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
      children: {
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      },
      _count: {
        select: {
          products: true,
          children: true,
        },
      },
    },
  });

  return category;
};

// Create a category
const createCategory = async (categoryData) => {
  const { name, slug, description, parentId, sortOrder, isActive } =
    categoryData;

  if (parentId !== undefined && parentId !== null) {
    const parent = await prisma.category.findUnique({
      where: { id: parentId },
      select: { id: true },
    });

    if (!parent) {
      throw createError("دسته‌بندی والد پیدا نشد.", 404);
    }
  }

  return prisma.category.create({
    data: {
      name,
      slug,
      description,
      parentId: parentId ?? null,
      sortOrder: sortOrder ?? 0,
      isActive: isActive ?? true,
    },
  });
};

// Update a category
const updateCategory = async (id, categoryData) => {
  const existingCategory = await prisma.category.findUnique({
    where: { id },
    select: {
      id: true,
    },
  });

  if (!existingCategory) {
    throw createError("دسته‌بندی موردنظر پیدا نشد.", 404);
  }

  const { name, slug, description, parentId, sortOrder, isActive } =
    categoryData;

  // Validate parent and prevent circular hierarchy
  if (parentId !== undefined) {
    if (parentId === id) {
      throw createError("یک دسته‌بندی نمی‌تواند والد خودش باشد.", 400);
    }

    if (parentId !== null) {
      let currentParentId = parentId;

      while (currentParentId !== null) {
        const parent = await prisma.category.findUnique({
          where: { id: currentParentId },
          select: {
            id: true,
            parentId: true,
          },
        });

        if (!parent) {
          throw createError("دسته‌بندی والد پیدا نشد.", 404);
        }

        if (parent.id === id) {
          throw createError(
            "امکان قرار دادن دسته‌بندی زیرمجموعه خودش وجود ندارد.",
            400,
          );
        }

        currentParentId = parent.parentId;
      }
    }
  }

  return prisma.category.update({
    where: { id },
    data: {
      ...(name !== undefined && { name }),
      ...(slug !== undefined && { slug }),
      ...(description !== undefined && { description }),
      ...(parentId !== undefined && { parentId }),
      ...(sortOrder !== undefined && { sortOrder }),
      ...(isActive !== undefined && { isActive }),
    },
  });
};

// Delete a category
const deleteCategory = async (id) => {
  const category = await prisma.category.findUnique({
    where: { id },
    select: {
      id: true,
      _count: {
        select: {
          products: true,
          children: true,
        },
      },
    },
  });

  if (!category) {
    throw createError("دسته‌بندی موردنظر پیدا نشد.", 404);
  }

  if (category._count.products > 0) {
    throw createError(
      "این دسته‌بندی دارای محصول است و امکان حذف آن وجود ندارد.",
      409,
    );
  }

  if (category._count.children > 0) {
    throw createError(
      "ابتدا باید زیردسته‌های این دسته‌بندی حذف یا منتقل شوند.",
      409,
    );
  }

  return prisma.category.delete({
    where: { id },
  });
};

module.exports = {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
};
