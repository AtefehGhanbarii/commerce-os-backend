const prisma = require("../lib/prisma");

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Get all brands
async function getBrands({ includeInactive = false } = {}) {
  const where = includeInactive ? {} : { isActive: true };

  return prisma.brand.findMany({
    where,
    orderBy: {
      name: "asc",
    },
  });
}

// Get one brand by ID
async function getBrandById(id) {
  const brand = await prisma.brand.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          products: true,
        },
      },
    },
  });

  if (!brand) {
    throw createError("برند موردنظر پیدا نشد.", 404);
  }

  return brand;
}

// Create a new brand
async function createBrand(brandData) {
  const brand = await prisma.brand.create({
    data: {
      name: brandData.name,
      slug: brandData.slug,
      description: brandData.description ?? null,
      logo: brandData.logo ?? null,
      isActive: brandData.isActive ?? true,
    },
  });

  return brand;
}

// Update an existing brand
async function updateBrand(id, brandData) {
  const existingBrand = await prisma.brand.findUnique({
    where: { id },
  });

  if (!existingBrand) {
    throw createError("برند موردنظر پیدا نشد.", 404);
  }

  const data = {};

  if (brandData.name !== undefined) {
    data.name = brandData.name;
  }

  if (brandData.slug !== undefined) {
    data.slug = brandData.slug;
  }

  if (brandData.description !== undefined) {
    data.description = brandData.description;
  }

  if (brandData.logo !== undefined) {
    data.logo = brandData.logo;
  }

  if (brandData.isActive !== undefined) {
    data.isActive = brandData.isActive;
  }

  return prisma.brand.update({
    where: { id },
    data,
  });
}

// Delete a brand
async function deleteBrand(id) {
  const brand = await prisma.brand.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          products: true,
        },
      },
    },
  });

  if (!brand) {
    throw createError("برند موردنظر پیدا نشد.", 404);
  }

  if (brand._count.products > 0) {
    throw createError(
      "این برند دارای محصول است. ابتدا محصولات آن را به برند دیگری منتقل کنید.",
      400,
    );
  }

  await prisma.brand.delete({
    where: { id },
  });

  return brand;
}

module.exports = {
  getBrands,
  getBrandById,
  createBrand,
  updateBrand,
  deleteBrand,
};
