const prisma = require("../lib/prisma");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validatePositiveId(id, fieldName = "شناسه") {
  const parsedId = Number(id);

  if (!Number.isSafeInteger(parsedId) || parsedId <= 0) {
    throw createError(`${fieldName} معتبر نیست.`);
  }

  return parsedId;
}

function validatePositiveQuantity(quantity) {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw createError("تعداد باید عدد صحیح و بزرگ‌تر از صفر باشد.");
  }

  return quantity;
}

// ============================================
// UPDATE INVENTORY
// IN | OUT | RETURN | ADJUSTMENT
// ============================================

async function updateInventory(variantId, movementData, createdById) {
  const parsedVariantId = validatePositiveId(variantId, "شناسه تنوع محصول");

  const parsedCreatedById = validatePositiveId(createdById, "شناسه کاربر");

  const { type, quantity, note } = movementData;

  const allowedTypes = ["IN", "OUT", "RETURN", "ADJUSTMENT"];

  if (!allowedTypes.includes(type)) {
    throw createError("نوع عملیات موجودی معتبر نیست.");
  }

  if (type !== "ADJUSTMENT") {
    validatePositiveQuantity(quantity);
  }

  if (
    type === "ADJUSTMENT" &&
    (!Number.isSafeInteger(quantity) || quantity < 0)
  ) {
    throw createError("موجودی جدید باید عدد صحیح و غیرمنفی باشد.");
  }

  if (note !== undefined && (typeof note !== "string" || note.length > 500)) {
    throw createError("توضیحات باید حداکثر ۵۰۰ کاراکتر باشد.");
  }

  return prisma.$transaction(async (tx) => {
    // قفل ردیف تنوع محصول برای جلوگیری از تغییر هم‌زمان موجودی
    const variants = await tx.$queryRaw`
      SELECT id, stock, "reservedStock"
      FROM "ProductVariant"
      WHERE id = ${parsedVariantId}
      FOR UPDATE
    `;

    const variant = variants[0];

    if (!variant) {
      throw createError("تنوع محصول موردنظر پیدا نشد.", 404);
    }

    const stockBefore = variant.stock;
    const reservedStock = variant.reservedStock;

    let stockAfter = stockBefore;
    let movementQuantity = quantity;

    switch (type) {
      case "IN":
      case "RETURN":
        stockAfter = stockBefore + quantity;
        break;

      case "OUT": {
        const availableStock = stockBefore - reservedStock;

        if (quantity > availableStock) {
          throw createError(
            `موجودی قابل فروش کافی نیست. موجودی آزاد: ${availableStock}`,
            409,
          );
        }

        stockAfter = stockBefore - quantity;
        break;
      }

      case "ADJUSTMENT": {
        const availableStock = quantity - reservedStock;

        if (availableStock < 0) {
          throw createError(
            "موجودی جدید نمی‌تواند کمتر از موجودی رزروشده باشد.",
            409,
          );
        }

        stockAfter = quantity;
        movementQuantity = Math.abs(stockAfter - stockBefore);

        if (stockAfter === stockBefore) {
          throw createError("موجودی جدید با موجودی فعلی یکسان است.");
        }

        break;
      }
    }

    if (!Number.isSafeInteger(stockAfter)) {
      throw createError("مقدار موجودی از محدوده مجاز خارج شده است.");
    }

    // به‌روزرسانی موجودی
    await tx.productVariant.update({
      where: { id: parsedVariantId },
      data: { stock: stockAfter },
    });

    // ثبت تاریخچه تغییر موجودی
    const movement = await tx.inventoryMovement.create({
      data: {
        variantId: parsedVariantId,
        type,
        quantity: movementQuantity,
        stockBefore,
        stockAfter,
        note: note?.trim() || null,
        createdById: parsedCreatedById,
      },
    });

    return {
      variantId: parsedVariantId,
      type,
      stockBefore,
      stockAfter,
      reservedStock,
      availableStock: stockAfter - reservedStock,
      movement,
    };
  });
}

// ============================================
// GET INVENTORY MOVEMENTS
// ============================================

async function getInventoryMovements({
  variantId,
  productId,
  type,
  page = 1,
  limit = 20,
}) {
  const where = {};

  if (variantId !== undefined) {
    where.variantId = validatePositiveId(variantId, "شناسه تنوع محصول");
  }

  if (productId !== undefined) {
    where.variant = {
      productId: validatePositiveId(productId, "شناسه محصول"),
    };
  }

  if (type !== undefined) {
    const allowedTypes = ["IN", "OUT", "RETURN", "ADJUSTMENT"];

    if (!allowedTypes.includes(type)) {
      throw createError("نوع گردش موجودی معتبر نیست.");
    }

    where.type = type;
  }

  const parsedPage = Number(page);
  const parsedLimit = Number(limit);

  if (!Number.isSafeInteger(parsedPage) || parsedPage < 1) {
    throw createError("شماره صفحه معتبر نیست.");
  }

  if (
    !Number.isSafeInteger(parsedLimit) ||
    parsedLimit < 1 ||
    parsedLimit > 100
  ) {
    throw createError("تعداد نتایج در هر صفحه باید بین ۱ تا ۱۰۰ باشد.");
  }

  const skip = (parsedPage - 1) * parsedLimit;

  const [movements, total] = await Promise.all([
    prisma.inventoryMovement.findMany({
      where,
      include: {
        variant: {
          select: {
            id: true,
            sku: true,
            title: true,
            product: {
              select: {
                id: true,
                title: true,
                slug: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      skip,
      take: parsedLimit,
    }),

    prisma.inventoryMovement.count({ where }),
  ]);

  return {
    movements,
    pagination: {
      total,
      page: parsedPage,
      limit: parsedLimit,
      totalPages: Math.ceil(total / parsedLimit),
    },
  };
}

// ============================================
// GET INVENTORY SUMMARY
// ============================================

async function getInventorySummary() {
  const [variants, movementCount] = await Promise.all([
    prisma.productVariant.findMany({
      where: {
        isActive: true,
      },
      select: {
        id: true,
        sku: true,
        title: true,
        price: true,
        stock: true,
        reservedStock: true,
        product: {
          select: {
            id: true,
            title: true,
            slug: true,
          },
        },
      },
      orderBy: {
        stock: "asc",
      },
    }),

    prisma.inventoryMovement.count(),
  ]);

  const summary = variants.reduce(
    (result, variant) => {
      result.totalVariants += 1;
      result.totalStock += variant.stock;
      result.totalReservedStock += variant.reservedStock;
      result.totalAvailableStock += variant.stock - variant.reservedStock;

      if (variant.stock === 0) {
        result.outOfStockVariants += 1;
      } else if (variant.stock - variant.reservedStock <= 5) {
        result.lowStockVariants += 1;
      }

      return result;
    },
    {
      totalVariants: 0,
      totalStock: 0,
      totalReservedStock: 0,
      totalAvailableStock: 0,
      outOfStockVariants: 0,
      lowStockVariants: 0,
      movementCount,
    },
  );

  return {
    summary,
    variants,
  };
}

module.exports = {
  updateInventory,
  getInventoryMovements,
  getInventorySummary,
};
