const prisma = require("../lib/prisma");
const fs = require("fs/promises");
const path = require("path");

// ============================================
// HELPERS
// ============================================

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validatePositiveId(id, fieldName = "شناسه") {
  const parsedId = Number(id);

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    throw createError(`${fieldName} معتبر نیست.`);
  }

  return parsedId;
}

function validateRelations({ categoryId, brandId }) {
  return prisma.category
    .findUnique({ where: { id: categoryId } })
    .then(async (category) => {
      if (!category || !category.isActive) {
        throw createError("دسته‌بندی انتخاب‌شده وجود ندارد یا غیرفعال است.");
      }

      if (brandId !== undefined && brandId !== null) {
        const brand = await prisma.brand.findUnique({
          where: { id: brandId },
        });

        if (!brand || !brand.isActive) {
          throw createError("برند انتخاب‌شده وجود ندارد یا غیرفعال است.");
        }
      }
    });
}

function validateProductStatus(status) {
  if (!["DRAFT", "PUBLISHED", "ARCHIVED"].includes(status)) {
    throw createError("وضعیت محصول معتبر نیست.");
  }
}

function validateOptions(options) {
  if (!Array.isArray(options)) {
    throw createError("گزینه‌های محصول باید آرایه باشند.");
  }

  const optionMap = new Map();

  for (const option of options) {
    if (
      typeof option.name !== "string" ||
      !option.name.trim() ||
      !Array.isArray(option.values) ||
      option.values.length === 0
    ) {
      throw createError("هر گزینه باید نام و حداقل یک مقدار داشته باشد.");
    }

    const optionName = option.name.trim();

    if (optionMap.has(optionName)) {
      throw createError("نام گزینه‌های محصول نباید تکراری باشد.");
    }

    const values = new Set();

    for (const item of option.values) {
      if (typeof item !== "string" || !item.trim()) {
        throw createError("مقدار گزینه‌ها نمی‌تواند خالی باشد.");
      }

      const value = item.trim();

      if (values.has(value)) {
        throw createError(
          `مقدار تکراری برای گزینه ${optionName} ارسال شده است.`,
        );
      }

      values.add(value);
    }

    optionMap.set(optionName, values);
  }

  return optionMap;
}

function validateVariants(variants, optionMap) {
  if (!Array.isArray(variants) || variants.length === 0) {
    throw createError("هر محصول باید حداقل یک تنوع داشته باشد.");
  }

  const skuSet = new Set();
  const barcodeSet = new Set();

  let defaultCount = 0;

  for (const variant of variants) {
    if (
      !variant.sku ||
      typeof variant.sku !== "string" ||
      !variant.sku.trim()
    ) {
      throw createError("SKU هر تنوع الزامی است.");
    }

    const sku = variant.sku.trim();

    if (skuSet.has(sku)) {
      throw createError("SKU تنوع‌ها نباید تکراری باشد.");
    }

    skuSet.add(sku);

    if (
      variant.barcode !== undefined &&
      variant.barcode !== null &&
      variant.barcode !== ""
    ) {
      const barcode = String(variant.barcode).trim();

      if (barcodeSet.has(barcode)) {
        throw createError("بارکد تنوع‌ها نباید تکراری باشد.");
      }

      barcodeSet.add(barcode);
    }

    if (!Number.isSafeInteger(variant.price) || variant.price <= 0) {
      throw createError("قیمت هر تنوع باید عدد صحیح و بیشتر از صفر باشد.");
    }

    if (
      variant.compareAtPrice !== undefined &&
      variant.compareAtPrice !== null &&
      (!Number.isSafeInteger(variant.compareAtPrice) ||
        variant.compareAtPrice <= 0)
    ) {
      throw createError("قیمت قبل از تخفیف معتبر نیست.");
    }

    if (
      variant.stock !== undefined &&
      (!Number.isInteger(variant.stock) || variant.stock < 0)
    ) {
      throw createError("موجودی باید عدد صحیح و غیرمنفی باشد.");
    }

    if (variant.isDefault === true) {
      defaultCount += 1;
    }

    if (
      variant.optionValues !== undefined &&
      !Array.isArray(variant.optionValues)
    ) {
      throw createError("مقادیر گزینه‌های تنوع باید آرایه باشند.");
    }

    for (const selected of variant.optionValues ?? []) {
      if (
        typeof selected.optionName !== "string" ||
        typeof selected.value !== "string"
      ) {
        throw createError("مقادیر انتخاب‌شده برای تنوع معتبر نیستند.");
      }

      const values = optionMap.get(selected.optionName.trim());

      if (!values || !values.has(selected.value.trim())) {
        throw createError(
          `مقدار ${selected.value} برای گزینه ${selected.optionName} تعریف نشده است.`,
        );
      }
    }
  }

  if (defaultCount > 1) {
    throw createError("فقط یک تنوع می‌تواند پیش‌فرض باشد.");
  }
}

function validateImages(images) {
  if (!Array.isArray(images)) {
    throw createError("تصاویر محصول باید آرایه باشند.");
  }

  let primaryCount = 0;

  for (const image of images) {
    if (typeof image.url !== "string" || !image.url.trim()) {
      throw createError("آدرس تصویر الزامی است.");
    }

    if (image.isPrimary === true) {
      primaryCount += 1;
    }

    if (
      image.id !== undefined &&
      (!Number.isInteger(Number(image.id)) || Number(image.id) <= 0)
    ) {
      throw createError("شناسه تصویر معتبر نیست.");
    }

    if (
      image.sortOrder !== undefined &&
      (!Number.isInteger(image.sortOrder) || image.sortOrder < 0)
    ) {
      throw createError("ترتیب تصویر معتبر نیست.");
    }
  }

  if (primaryCount > 1) {
    throw createError("فقط یک تصویر می‌تواند تصویر اصلی باشد.");
  }
}

function validateSpecifications(specifications) {
  if (!Array.isArray(specifications)) {
    throw createError("مشخصات فنی باید آرایه باشند.");
  }

  for (const specification of specifications) {
    if (
      typeof specification.name !== "string" ||
      !specification.name.trim() ||
      typeof specification.value !== "string" ||
      !specification.value.trim()
    ) {
      throw createError("نام و مقدار مشخصات فنی الزامی است.");
    }

    if (
      specification.sortOrder !== undefined &&
      (!Number.isInteger(specification.sortOrder) ||
        specification.sortOrder < 0)
    ) {
      throw createError("ترتیب مشخصات فنی معتبر نیست.");
    }
  }
}

const productDetailsInclude = {
  category: {
    include: {
      parent: true,
    },
  },
  brand: true,

  variants: {
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
    include: {
      optionValues: {
        include: {
          optionValue: {
            include: {
              option: true,
            },
          },
        },
      },
      images: {
        orderBy: { sortOrder: "asc" },
      },
    },
  },

  options: {
    include: {
      values: true,
    },
  },

  images: {
    orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
  },

  specifications: {
    orderBy: { sortOrder: "asc" },
  },
};

// ============================================
// GET PRODUCTS
// ============================================

async function getProducts({
  page = 1,
  limit = 12,
  search,
  categoryId,
  brandId,
  minPrice,
  maxPrice,
  status,
  isFeatured,
  sortBy = "createdAt",
  sortOrder = "desc",
}) {
  const allowedSortFields = ["createdAt", "updatedAt", "title"];

  if (!allowedSortFields.includes(sortBy)) {
    throw createError("فیلد مرتب‌سازی معتبر نیست.");
  }

  if (!["asc", "desc"].includes(sortOrder)) {
    throw createError("ترتیب مرتب‌سازی معتبر نیست.");
  }

  const where = {
    ...(search && {
      OR: [
        { title: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        {
          shortDescription: {
            contains: search,
            mode: "insensitive",
          },
        },
      ],
    }),

    ...(categoryId !== undefined && { categoryId }),
    ...(brandId !== undefined && { brandId }),
    ...(status && { status }),
    ...(isFeatured !== undefined && { isFeatured }),

    ...((minPrice !== undefined || maxPrice !== undefined) && {
      variants: {
        some: {
          isActive: true,
          price: {
            ...(minPrice !== undefined && { gte: minPrice }),
            ...(maxPrice !== undefined && { lte: maxPrice }),
          },
        },
      },
    }),
  };

  const skip = (page - 1) * limit;

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: true,
        brand: true,
        variants: {
          where: { isActive: true },
          orderBy: { isDefault: "desc" },
        },
        images: {
          orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
        },
      },
      orderBy: {
        [sortBy]: sortOrder,
      },
      skip,
      take: limit,
    }),

    prisma.product.count({ where }),
  ]);

  return {
    products,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ============================================
// GET PRODUCT BY ID
// ============================================

async function getProductById(id) {
  const productId = validatePositiveId(id, "شناسه محصول");

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: productDetailsInclude,
  });

  if (!product) {
    throw createError("محصول موردنظر پیدا نشد.", 404);
  }

  return product;
}

// ============================================
// CREATE PRODUCT
// ============================================

async function createProduct(productData, createdById = null) {
  if (createdById !== null) {
    createdById = validatePositiveId(createdById, "شناسه کاربر");
  }

  const {
    title,
    slug,
    shortDescription,
    description,
    categoryId,
    brandId,
    warrantyTitle,
    warrantyMonths,
    status = "DRAFT",
    isFeatured = false,
    variants,
    options = [],
    images = [],
    specifications = [],
  } = productData;

  if (
    typeof title !== "string" ||
    !title.trim() ||
    typeof slug !== "string" ||
    !slug.trim()
  ) {
    throw createError("عنوان و نامک محصول الزامی هستند.");
  }

  if (!Array.isArray(variants) || variants.length === 0) {
    throw createError("هر محصول باید حداقل یک تنوع داشته باشد.");
  }

  const parsedCategoryId = validatePositiveId(categoryId, "شناسه دسته‌بندی");

  const parsedBrandId =
    brandId === undefined || brandId === null
      ? null
      : validatePositiveId(brandId, "شناسه برند");

  validateProductStatus(status);

  if (
    warrantyMonths !== undefined &&
    warrantyMonths !== null &&
    (!Number.isInteger(warrantyMonths) || warrantyMonths < 0)
  ) {
    throw createError("مدت گارانتی معتبر نیست.");
  }

  if (typeof isFeatured !== "boolean") {
    throw createError("مقدار isFeatured معتبر نیست.");
  }

  await validateRelations({
    categoryId: parsedCategoryId,
    brandId: parsedBrandId,
  });

  const optionMap = validateOptions(options);
  validateVariants(variants, optionMap);
  validateImages(images);
  validateSpecifications(specifications);

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        title: title.trim(),
        slug: slug.trim(),
        shortDescription: shortDescription?.trim() || null,
        description: description?.trim() || null,
        categoryId: parsedCategoryId,
        brandId: parsedBrandId,
        warrantyTitle: warrantyTitle?.trim() || null,
        warrantyMonths: warrantyMonths ?? null,
        status,
        isFeatured,
        publishedAt: status === "PUBLISHED" ? new Date() : null,
      },
    });

    // ایجاد گزینه‌ها و مقادیر آن‌ها
    const optionValueMap = new Map();

    for (const option of options) {
      const createdOption = await tx.productOption.create({
        data: {
          productId: product.id,
          name: option.name.trim(),
        },
      });

      for (const value of option.values) {
        const createdValue = await tx.productOptionValue.create({
          data: {
            optionId: createdOption.id,
            value: value.trim(),
          },
        });

        optionValueMap.set(
          `${option.name.trim()}::${value.trim()}`,
          createdValue.id,
        );
      }
    }

    // ایجاد تنوع‌ها
    const variantIdBySku = new Map();

    for (let index = 0; index < variants.length; index += 1) {
      const variant = variants[index];
      const initialStock = variant.stock ?? 0;

      const createdVariant = await tx.productVariant.create({
        data: {
          productId: product.id,
          title: variant.title?.trim() || null,
          sku: variant.sku.trim(),
          barcode: variant.barcode?.trim() || null,
          price: variant.price,
          compareAtPrice: variant.compareAtPrice ?? null,
          stock: initialStock,
          reservedStock: 0,
          isDefault:
            variant.isDefault === true ||
            (index === 0 && !variants.some((item) => item.isDefault)),
          isActive: variant.isActive ?? true,
        },
      });

      if (initialStock > 0) {
        await tx.inventoryMovement.create({
          data: {
            variantId: createdVariant.id,
            type: "IN",
            quantity: initialStock,
            stockBefore: 0,
            stockAfter: initialStock,
            note: "ثبت موجودی اولیه هنگام ایجاد محصول",
            createdById,
          },
        });
      }

      variantIdBySku.set(variant.sku.trim(), createdVariant.id);

      for (const selected of variant.optionValues ?? []) {
        const optionValueId = optionValueMap.get(
          `${selected.optionName.trim()}::${selected.value.trim()}`,
        );

        await tx.productVariantOptionValue.create({
          data: {
            variantId: createdVariant.id,
            optionValueId,
          },
        });
      }
    }

    // ایجاد تصاویر
    for (const image of images) {
      let variantId = null;

      if (image.variantSku) {
        variantId = variantIdBySku.get(image.variantSku);

        if (!variantId) {
          throw createError("SKU تنوع مرتبط با تصویر معتبر نیست.");
        }
      }

      await tx.productImage.create({
        data: {
          productId: product.id,
          variantId,
          url: image.url.trim(),
          altText: image.altText?.trim() || null,
          isPrimary: image.isPrimary ?? false,
          sortOrder: image.sortOrder ?? 0,
        },
      });
    }

    // ایجاد مشخصات فنی
    for (const specification of specifications) {
      await tx.productSpecification.create({
        data: {
          productId: product.id,
          group: specification.group?.trim() || null,
          name: specification.name.trim(),
          value: specification.value.trim(),
          sortOrder: specification.sortOrder ?? 0,
        },
      });
    }

    return tx.product.findUnique({
      where: { id: product.id },
      include: productDetailsInclude,
    });
  });
}

// ============================================
// UPDATE PRODUCT
// ============================================

async function updateProduct(id, productData, updatedById = null) {
  const productId = validatePositiveId(id, "شناسه محصول");

  if (updatedById !== null) {
    updatedById = validatePositiveId(updatedById, "شناسه کاربر");
  }

  const existingProduct = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      variants: {
        include: {
          _count: {
            select: {
              movements: true,
              orderItems: true,
            },
          },
        },
      },
      images: true,
    },
  });

  if (!existingProduct) {
    throw createError("محصول موردنظر پیدا نشد.", 404);
  }

  const data = {};

  const allowedFields = [
    "title",
    "slug",
    "shortDescription",
    "description",
    "warrantyTitle",
    "warrantyMonths",
    "isFeatured",
  ];

  for (const field of allowedFields) {
    if (productData[field] !== undefined) {
      const value = productData[field];

      data[field] = typeof value === "string" ? value.trim() || null : value;
    }
  }

  if (productData.title !== undefined && !data.title) {
    throw createError("عنوان محصول نمی‌تواند خالی باشد.");
  }

  if (productData.slug !== undefined && !data.slug) {
    throw createError("نامک محصول نمی‌تواند خالی باشد.");
  }

  if (
    productData.warrantyMonths !== undefined &&
    productData.warrantyMonths !== null &&
    (!Number.isInteger(productData.warrantyMonths) ||
      productData.warrantyMonths < 0)
  ) {
    throw createError("مدت گارانتی معتبر نیست.");
  }

  if (
    productData.isFeatured !== undefined &&
    typeof productData.isFeatured !== "boolean"
  ) {
    throw createError("مقدار isFeatured معتبر نیست.");
  }

  if (productData.categoryId !== undefined) {
    data.categoryId = validatePositiveId(
      productData.categoryId,
      "شناسه دسته‌بندی",
    );
  }

  if (productData.brandId !== undefined) {
    data.brandId =
      productData.brandId === null
        ? null
        : validatePositiveId(productData.brandId, "شناسه برند");
  }

  if (productData.status !== undefined) {
    validateProductStatus(productData.status);
    data.status = productData.status;

    if (
      productData.status === "PUBLISHED" &&
      existingProduct.publishedAt === null
    ) {
      data.publishedAt = new Date();
    }
  }

  if (data.categoryId !== undefined || data.brandId !== undefined) {
    await validateRelations({
      categoryId: data.categoryId ?? existingProduct.categoryId,
      brandId:
        data.brandId !== undefined ? data.brandId : existingProduct.brandId,
    });
  }

  const hasVariants = productData.variants !== undefined;
  const hasOptions = productData.options !== undefined;
  const hasImages = productData.images !== undefined;
  const hasSpecifications = productData.specifications !== undefined;

  if (hasOptions && !hasVariants) {
    throw createError(
      "برای تغییر گزینه‌ها، اطلاعات تنوع‌ها نیز باید ارسال شوند.",
    );
  }

  let optionMap;

  if (hasOptions) {
    optionMap = validateOptions(productData.options);
  }

  if (hasVariants) {
    validateVariants(productData.variants, optionMap ?? new Map());

    // اگر گزینه‌ها در درخواست ارسال نشده‌اند، تنوع جدید نباید
    // گزینه جدیدی معرفی کند.
    if (!hasOptions) {
      for (const variant of productData.variants) {
        if ((variant.optionValues ?? []).length > 0) {
          throw createError(
            "برای تغییر مقادیر گزینه‌های تنوع، آرایه options را نیز ارسال کنید.",
          );
        }
      }
    }
  }

  if (hasImages) {
    validateImages(productData.images);
  }

  if (hasSpecifications) {
    validateSpecifications(productData.specifications);
  }

  const removedImageUrls = [];

  const updatedProduct = await prisma.$transaction(async (tx) => {
    // 1. به‌روزرسانی اطلاعات اصلی محصول
    if (Object.keys(data).length > 0) {
      await tx.product.update({
        where: { id: productId },
        data,
      });
    }

    // 2. به‌روزرسانی تنوع‌ها
    const variantIdBySku = new Map();

    if (hasVariants) {
      const submittedIds = new Set();

      // بررسی شناسه تنوع‌ها و یکتایی SKU/Barcode در دیتابیس
      for (const variant of productData.variants) {
        if (variant.id !== undefined) {
          const variantId = validatePositiveId(variant.id, "شناسه تنوع");

          if (submittedIds.has(variantId)) {
            throw createError("شناسه تنوع تکراری ارسال شده است.");
          }

          submittedIds.add(variantId);

          const existingVariant = existingProduct.variants.find(
            (item) => item.id === variantId,
          );

          if (!existingVariant) {
            throw createError(
              "یکی از تنوع‌های ارسالی متعلق به این محصول نیست.",
            );
          }
        }

        const duplicateSku = await tx.productVariant.findFirst({
          where: {
            sku: variant.sku.trim(),
            ...(variant.id !== undefined && {
              id: { not: Number(variant.id) },
            }),
          },
        });

        if (duplicateSku) {
          throw createError(
            `SKU ${variant.sku} قبلاً برای تنوع دیگری ثبت شده است.`,
            409,
          );
        }

        if (variant.barcode) {
          const duplicateBarcode = await tx.productVariant.findFirst({
            where: {
              barcode: variant.barcode.trim(),
              ...(variant.id !== undefined && {
                id: { not: Number(variant.id) },
              }),
            },
          });

          if (duplicateBarcode) {
            throw createError(
              `بارکد ${variant.barcode} قبلاً ثبت شده است.`,
              409,
            );
          }
        }
      }

      const activeVariants = [];

      for (let index = 0; index < productData.variants.length; index += 1) {
        const variant = productData.variants[index];

        let savedVariant;

        if (variant.id !== undefined) {
          const variantId = Number(variant.id);

          const previousVariant = existingProduct.variants.find(
            (item) => item.id === variantId,
          );

          const nextStock =
            variant.stock !== undefined ? variant.stock : previousVariant.stock;

          if (nextStock < previousVariant.reservedStock) {
            throw createError(
              `موجودی تنوع ${variant.sku} نمی‌تواند از موجودی رزروشده کمتر باشد.`,
              409,
            );
          }

          savedVariant = await tx.productVariant.update({
            where: { id: variantId },
            data: {
              title:
                variant.title !== undefined
                  ? variant.title?.trim() || null
                  : previousVariant.title,
              sku: variant.sku.trim(),
              barcode:
                variant.barcode !== undefined
                  ? variant.barcode?.trim() || null
                  : previousVariant.barcode,
              price: variant.price,
              compareAtPrice:
                variant.compareAtPrice !== undefined
                  ? variant.compareAtPrice
                  : previousVariant.compareAtPrice,
              stock: nextStock,
              isDefault: variant.isDefault ?? false,
              isActive: variant.isActive ?? true,
            },
          });

          // ثبت تغییر موجودی
          if (nextStock !== previousVariant.stock) {
            const difference = nextStock - previousVariant.stock;

            await tx.inventoryMovement.create({
              data: {
                variantId,
                type: difference > 0 ? "IN" : "OUT",
                quantity: Math.abs(difference),
                stockBefore: previousVariant.stock,
                stockAfter: nextStock,
                note: "اصلاح موجودی هنگام ویرایش محصول",
                createdById: updatedById,
              },
            });
          }
        } else {
          const initialStock = variant.stock ?? 0;

          savedVariant = await tx.productVariant.create({
            data: {
              productId,
              title: variant.title?.trim() || null,
              sku: variant.sku.trim(),
              barcode: variant.barcode?.trim() || null,
              price: variant.price,
              compareAtPrice: variant.compareAtPrice ?? null,
              stock: initialStock,
              reservedStock: 0,
              isDefault: variant.isDefault ?? false,
              isActive: variant.isActive ?? true,
            },
          });

          if (initialStock > 0) {
            await tx.inventoryMovement.create({
              data: {
                variantId: savedVariant.id,
                type: "IN",
                quantity: initialStock,
                stockBefore: 0,
                stockAfter: initialStock,
                note: "ثبت موجودی اولیه هنگام افزودن تنوع",
                createdById: updatedById,
              },
            });
          }
        }

        if (savedVariant.isActive) {
          activeVariants.push(savedVariant);
        }

        variantIdBySku.set(savedVariant.sku, savedVariant.id);
      }

      // تنوع‌هایی که از فرم حذف شده‌اند فیزیکی حذف نمی‌شوند.
      // فقط غیرفعال می‌شوند تا سوابق سفارش و انبار حفظ شود.
      for (const oldVariant of existingProduct.variants) {
        if (!submittedIds.has(oldVariant.id)) {
          if (oldVariant.reservedStock > 0) {
            throw createError(
              `تنوع ${oldVariant.sku} موجودی رزروشده دارد و نمی‌توان آن را غیرفعال کرد.`,
              409,
            );
          }

          await tx.productVariant.update({
            where: { id: oldVariant.id },
            data: {
              isActive: false,
              isDefault: false,
            },
          });
        }
      }

      if (activeVariants.length === 0) {
        throw createError("محصول باید حداقل یک تنوع فعال داشته باشد.");
      }

      const defaultVariants = activeVariants.filter(
        (variant) => variant.isDefault,
      );

      if (defaultVariants.length > 1) {
        throw createError("فقط یک تنوع فعال می‌تواند پیش‌فرض باشد.");
      }

      if (defaultVariants.length === 0) {
        await tx.productVariant.update({
          where: { id: activeVariants[0].id },
          data: { isDefault: true },
        });
      }
    }

    // 3. بازسازی گزینه‌ها و اتصال آن‌ها به تنوع‌ها
    if (hasOptions) {
      await tx.productOption.deleteMany({
        where: { productId },
      });

      const optionValueMap = new Map();

      for (const option of productData.options) {
        const createdOption = await tx.productOption.create({
          data: {
            productId,
            name: option.name.trim(),
          },
        });

        for (const value of option.values) {
          const createdValue = await tx.productOptionValue.create({
            data: {
              optionId: createdOption.id,
              value: value.trim(),
            },
          });

          optionValueMap.set(
            `${option.name.trim()}::${value.trim()}`,
            createdValue.id,
          );
        }
      }

      for (const variant of productData.variants) {
        const savedVariant = await tx.productVariant.findFirst({
          where: {
            productId,
            sku: variant.sku.trim(),
          },
        });

        if (!savedVariant) {
          throw createError(
            `تنوع ${variant.sku} برای اتصال گزینه‌ها پیدا نشد.`,
          );
        }

        for (const selected of variant.optionValues ?? []) {
          const optionValueId = optionValueMap.get(
            `${selected.optionName.trim()}::${selected.value.trim()}`,
          );

          if (!optionValueId) {
            throw createError("یکی از مقادیر گزینه تنوع معتبر نیست.");
          }

          await tx.productVariantOptionValue.create({
            data: {
              variantId: savedVariant.id,
              optionValueId,
            },
          });
        }
      }
    }

    // 4. بازسازی تصاویر محصول
    if (hasImages) {
      const submittedImageIds = new Set();

      for (const image of productData.images) {
        if (image.id !== undefined) {
          const imageId = validatePositiveId(image.id, "شناسه تصویر");

          if (submittedImageIds.has(imageId)) {
            throw createError("شناسه تصویر تکراری ارسال شده است.");
          }

          submittedImageIds.add(imageId);

          const existingImage = existingProduct.images.find(
            (item) => item.id === imageId,
          );

          if (!existingImage) {
            throw createError("یکی از تصاویر ارسالی متعلق به این محصول نیست.");
          }
        }
      }

      for (const oldImage of existingProduct.images) {
        if (!submittedImageIds.has(oldImage.id)) {
          removedImageUrls.push(oldImage.url);

          await tx.productImage.delete({
            where: { id: oldImage.id },
          });
        }
      }

      for (const image of productData.images) {
        let variantId = null;

        if (image.variantSku) {
          variantId = variantIdBySku.get(image.variantSku);

          if (!variantId) {
            const matchingVariant = await tx.productVariant.findFirst({
              where: {
                productId,
                sku: image.variantSku,
              },
            });

            if (!matchingVariant) {
              throw createError("SKU تنوع مرتبط با تصویر معتبر نیست.");
            }

            variantId = matchingVariant.id;
          }
        }

        const imageData = {
          variantId,
          url: image.url.trim(),
          altText: image.altText?.trim() || null,
          isPrimary: image.isPrimary ?? false,
          sortOrder: image.sortOrder ?? 0,
        };

        if (image.id !== undefined) {
          await tx.productImage.update({
            where: { id: Number(image.id) },
            data: imageData,
          });
        } else {
          await tx.productImage.create({
            data: {
              productId,
              ...imageData,
            },
          });
        }
      }
    }

    // 5. بازسازی مشخصات فنی
    if (hasSpecifications) {
      await tx.productSpecification.deleteMany({
        where: { productId },
      });

      if (productData.specifications.length > 0) {
        await tx.productSpecification.createMany({
          data: productData.specifications.map((specification) => ({
            productId,
            group: specification.group?.trim() || null,
            name: specification.name.trim(),
            value: specification.value.trim(),
            sortOrder: specification.sortOrder ?? 0,
          })),
        });
      }
    }

    return tx.product.findUnique({
      where: { id: productId },
      include: productDetailsInclude,
    });
  });

  // حذف فایل‌های تصاویر حذف‌شده فقط بعد از موفقیت تراکنش
  for (const imageUrl of removedImageUrls) {
    await deleteLocalProductImage(imageUrl);
  }

  return updatedProduct;
}

// ============================================
// DELETE LOCAL PRODUCT IMAGE
// ============================================

async function deleteLocalProductImage(imageUrl) {
  try {
    const parsedUrl = new URL(imageUrl);

    if (parsedUrl.pathname.startsWith("/uploads/products/") === false) {
      return;
    }

    const filename = path.basename(parsedUrl.pathname);

    // فقط فایل‌هایی با نام UUID که توسط آپلودر ساخته شده‌اند
    // امکان حذف از دیسک را دارند.
    const isValidFilename =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/i.test(
        filename,
      );

    if (!isValidFilename) {
      return;
    }

    const imagePath = path.join(__dirname, "../../uploads/products", filename);

    await fs.unlink(imagePath);
  } catch (error) {
    // نبودن فایل نباید باعث شکست ویرایش موفق محصول شود.
    if (error.code !== "ENOENT") {
      console.error("Product image cleanup failed:", error.message);
    }
  }
}

// ============================================
// DELETE PRODUCT
// ============================================

async function deleteProduct(id) {
  const productId = validatePositiveId(id, "شناسه محصول");

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      variants: {
        include: {
          _count: {
            select: {
              movements: true,
              orderItems: true,
            },
          },
        },
      },
    },
  });

  if (!product) {
    throw createError("محصول موردنظر پیدا نشد.", 404);
  }

  const hasHistory = product.variants.some(
    (variant) => variant._count.movements > 0 || variant._count.orderItems > 0,
  );

  if (hasHistory) {
    throw createError(
      "این محصول سابقه سفارش یا تغییر موجودی دارد و قابل حذف نیست. آن را آرشیو کنید.",
      409,
    );
  }

  return prisma.product.delete({
    where: { id: productId },
  });
}

// ============================================
// EXPORTS
// ============================================

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
