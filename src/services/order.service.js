const { Prisma } = require("@prisma/client");
const { randomBytes } = require("crypto");

const prisma = require("../lib/prisma");

const RESERVATION_MINUTES = 15;
const MAX_ORDER_ITEMS = 50;
const MAX_ITEM_QUANTITY = 99;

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

function generateOrderNumber() {
  const date = new Date();
  const datePart = date.toISOString().replace(/\D/g, "").slice(0, 14);
  const randomPart = randomBytes(4).toString("hex").toUpperCase();

  return `ORD-${datePart}-${randomPart}`;
}

function normalizeOrderItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw createError("سبد خرید خالی است.");
  }

  if (items.length > MAX_ORDER_ITEMS) {
    throw createError("تعداد اقلام سفارش بیش از حد مجاز است.");
  }

  const seenVariantIds = new Set();

  return items.map((item) => {
    if (!item || typeof item !== "object") {
      throw createError("اطلاعات یکی از اقلام سفارش معتبر نیست.");
    }

    const variantId = parsePositiveId(item.variantId, "شناسه محصول");
    const quantity = Number(item.quantity);

    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_ITEM_QUANTITY
    ) {
      throw createError(`تعداد درخواستی برای واریانت ${variantId} معتبر نیست.`);
    }

    if (seenVariantIds.has(variantId)) {
      throw createError("یک واریانت نباید چند بار در اقلام سفارش تکرار شود.");
    }

    seenVariantIds.add(variantId);

    return {
      variantId,
      quantity,
    };
  });
}

function validateCustomerNote(note) {
  if (note === undefined || note === null || note === "") {
    return null;
  }

  if (typeof note !== "string" || note.trim().length > 2000) {
    throw createError("توضیحات سفارش معتبر نیست.");
  }

  return note.trim();
}

// ============================================
// CREATE ORDER
// ============================================

async function createOrder(userId, data) {
  const addressId = parsePositiveId(data.addressId, "شناسه آدرس");
  const items = normalizeOrderItems(data.items);
  const customerNote = validateCustomerNote(data.customerNote);

  return prisma.$transaction(
    async (tx) => {
      // 1. Check that the address belongs to the current user.
      const address = await tx.address.findFirst({
        where: {
          id: addressId,
          userId,
        },
      });

      if (!address) {
        throw createError("آدرس انتخاب‌شده پیدا نشد.", 404);
      }

      // Resolve the selected active shipping method from the database.
      const requestedShippingMethodId = data.shippingMethodId
        ? parsePositiveId(data.shippingMethodId, "شناسه روش ارسال")
        : null;
      const shippingMethod = await tx.shippingMethod.findFirst({
        where: requestedShippingMethodId
          ? { id: requestedShippingMethodId, isActive: true }
          : { isActive: true, isDefault: true },
      });

      if (!shippingMethod) {
        throw createError(
          requestedShippingMethodId
            ? "روش ارسال انتخاب‌شده در دسترس نیست."
            : "روش ارسال پیش‌فرض تنظیم نشده است.",
          requestedShippingMethodId ? 400 : 503,
        );
      }

      const variantIds = items
        .map((item) => item.variantId)
        .sort((a, b) => a - b);

      // 2. Lock variant rows to prevent concurrent overselling.
      const lockedVariants = await tx.$queryRaw`
        SELECT id
        FROM "ProductVariant"
        WHERE id IN (${Prisma.join(variantIds)})
        ORDER BY id
        FOR UPDATE
      `;

      if (lockedVariants.length !== variantIds.length) {
        throw createError("یکی از محصولات انتخاب‌شده پیدا نشد.", 404);
      }

      // 3. Read current product and variant information from database.
      const variants = await tx.productVariant.findMany({
        where: {
          id: {
            in: variantIds,
          },
        },
        include: {
          product: {
            select: {
              id: true,
              title: true,
              slug: true,
              status: true,
              images: {
                orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
                select: {
                  url: true,
                  isPrimary: true,
                },
              },
            },
          },
          images: {
            orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
            select: {
              url: true,
              isPrimary: true,
            },
          },
          optionValues: {
            include: {
              optionValue: {
                include: {
                  option: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      const variantMap = new Map(
        variants.map((variant) => [variant.id, variant]),
      );

      const orderItems = [];
      let subtotal = 0;

      // 4. Validate stock and calculate prices using database values.
      for (const requestedItem of items) {
        const variant = variantMap.get(requestedItem.variantId);

        if (!variant) {
          throw createError("یکی از محصولات پیدا نشد.", 404);
        }

        if (!variant.isActive || variant.product.status !== "PUBLISHED") {
          throw createError(
            `محصول ${variant.product.title} در حال حاضر قابل خرید نیست.`,
          );
        }

        const availableStock = variant.stock - variant.reservedStock;

        if (availableStock < requestedItem.quantity) {
          throw createError(
            `موجودی محصول ${variant.product.title} کافی نیست. موجودی قابل فروش: ${Math.max(availableStock, 0)}`,
          );
        }

        if (!Number.isSafeInteger(variant.price) || variant.price < 0) {
          throw createError(`قیمت محصول ${variant.product.title} معتبر نیست.`);
        }

        const totalPrice = variant.price * requestedItem.quantity;

        if (!Number.isSafeInteger(totalPrice)) {
          throw createError("مبلغ سفارش بیش از حد مجاز است.");
        }

        subtotal += totalPrice;

        if (!Number.isSafeInteger(subtotal)) {
          throw createError("مبلغ سفارش بیش از حد مجاز است.");
        }

        const productImage = variant.images[0]?.url
          ? variant.images[0].url
          : variant.product.images[0]?.url || null;

        const optionsSnapshot = variant.optionValues.map((item) => ({
          option: item.optionValue.option.name,
          value: item.optionValue.value,
        }));

        orderItems.push({
          variantId: variant.id,
          productTitle: variant.product.title,
          productSlug: variant.product.slug,
          variantTitle: variant.title,
          sku: variant.sku,
          imageUrl: productImage,
          optionsSnapshot,
          quantity: requestedItem.quantity,
          unitPrice: variant.price,
          totalPrice,
        });
      }

      // 5. Calculate final amount on backend.
      const discountAmount = 0;
      const shippingCost = shippingMethod.price;
      const totalAmount = subtotal - discountAmount + shippingCost;

      if (!Number.isSafeInteger(totalAmount) || totalAmount < 0) {
        throw createError("مبلغ نهایی سفارش معتبر نیست.");
      }

      // 6. Reserve inventory.
      for (const item of items) {
        await tx.productVariant.update({
          where: {
            id: item.variantId,
          },
          data: {
            reservedStock: {
              increment: item.quantity,
            },
          },
        });
      }

      // 7. Create order with address snapshot and reservation expiry.
      const reservationExpiresAt = new Date(
        Date.now() + RESERVATION_MINUTES * 60 * 1000,
      );

      const order = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          userId,

          status: "PENDING_PAYMENT",
          paymentStatus: "PENDING",

          subtotal,
          discountAmount,
          shippingCost,
          shippingMethodId: shippingMethod.id,
          shippingMethod: shippingMethod.name,
          totalAmount,

          addressId: address.id,

          recipientName: address.recipientName,
          phone: address.phone,
          province: address.province,
          city: address.city,
          postalCode: address.postalCode,
          shippingAddress: address.address,
          plaque: address.plaque,
          unit: address.unit,

          customerNote,
          reservationExpiresAt,

          items: {
            create: orderItems,
          },
        },
        include: {
          items: true,
          shippingMethodConfig: {
            select: { id: true, code: true, name: true, carrier: true, price: true, minDays: true, maxDays: true },
          },
        },
      });

      return order;
    },
    {
      maxWait: 5000,
      timeout: 15000,
    },
  );
}

// ============================================
// GET USER ORDERS
// ============================================

async function getUserOrders(userId, query = {}) {
  const page = parsePagination(query.page, 1, 100000);
  const limit = parsePagination(query.limit, 10, 50);

  const where = {
    userId,
  };

  if (query.status) {
    const allowedStatuses = [
      "PENDING_PAYMENT",
      "CONFIRMED",
      "PROCESSING",
      "SHIPPED",
      "DELIVERED",
      "CANCELLED",
    ];

    if (!allowedStatuses.includes(query.status)) {
      throw createError("وضعیت سفارش معتبر نیست.");
    }

    where.status = query.status;
  }

  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        items: true,
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ============================================
// GET USER ORDER STATISTICS
// ============================================

async function getUserOrderStats(userId) {
  const groupedOrders = await prisma.order.groupBy({
    by: ["status"],
    where: {
      userId,
    },
    _count: {
      _all: true,
    },
  });

  const stats = {
    total: 0,
    PENDING_PAYMENT: 0,
    CONFIRMED: 0,
    PROCESSING: 0,
    SHIPPED: 0,
    DELIVERED: 0,
    CANCELLED: 0,
  };

  for (const item of groupedOrders) {
    stats[item.status] = item._count._all;
    stats.total += item._count._all;
  }

  stats.ACTIVE = stats.CONFIRMED + stats.PROCESSING + stats.SHIPPED;

  return stats;
}

// ============================================
// GET USER ORDER BY ID
// ============================================

async function getUserOrderById(orderId, userId) {
  const id = parsePositiveId(orderId, "شناسه سفارش");

  const order = await prisma.order.findFirst({
    where: {
      id,
      userId,
    },
    include: {
      items: true,
      payments: {
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          provider: true,
          status: true,
          amount: true,
          authority: true,
          transactionId: true,
          paidAt: true,
          failedAt: true,
          createdAt: true,
        },
      },
    },
  });

  if (!order) {
    throw createError("سفارش موردنظر پیدا نشد.", 404);
  }

  return order;
}

// ============================================
// GET ALL ORDERS (ADMIN)
// ============================================

async function getAllOrders(query = {}) {
  const page = parsePagination(query.page, 1, 100000);
  const limit = parsePagination(query.limit, 20, 100);

  const where = {};

  if (query.status) {
    const allowedStatuses = [
      "PENDING_PAYMENT",
      "CONFIRMED",
      "PROCESSING",
      "SHIPPED",
      "DELIVERED",
      "CANCELLED",
    ];

    if (!allowedStatuses.includes(query.status)) {
      throw createError("وضعیت سفارش معتبر نیست.");
    }

    where.status = query.status;
  }

  if (query.paymentStatus) {
    const allowedPaymentStatuses = ["PENDING", "SUCCESS", "FAILED", "REFUNDED"];

    if (!allowedPaymentStatuses.includes(query.paymentStatus)) {
      throw createError("وضعیت پرداخت معتبر نیست.");
    }

    where.paymentStatus = query.paymentStatus;
  }

  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        items: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ============================================
// GET ADMIN ORDER BY ID
// ============================================

async function getAdminOrderById(orderId) {
  const id = parsePositiveId(orderId, "شناسه سفارش");

  const order = await prisma.order.findUnique({
    where: {
      id,
    },
    include: {
      items: true,

      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },

      payments: {
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          provider: true,
          status: true,
          amount: true,
          authority: true,
          transactionId: true,
          paidAt: true,
          failedAt: true,
          createdAt: true,
        },
      },
    },
  });

  if (!order) {
    throw createError("سفارش موردنظر پیدا نشد.", 404);
  }

  return order;
}

// ============================================
// UPDATE ORDER STATUS (ADMIN)
// ============================================

async function updateOrderStatus(orderId, data) {
  const id = parsePositiveId(orderId, "شناسه سفارش");

  const { status, trackingCode, adminNote } = data;

  const allowedTransitions = {
    CONFIRMED: ["PROCESSING"],
    PROCESSING: ["SHIPPED"],
    SHIPPED: ["DELIVERED"],
  };

  if (
    typeof status !== "string" ||
    !["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"].includes(status)
  ) {
    throw createError("وضعیت درخواستی معتبر نیست.");
  }

  if (
    trackingCode !== undefined &&
    (typeof trackingCode !== "string" || trackingCode.trim().length > 100)
  ) {
    throw createError("کد رهگیری معتبر نیست.");
  }

  if (
    adminNote !== undefined &&
    (typeof adminNote !== "string" || adminNote.trim().length > 2000)
  ) {
    throw createError("یادداشت ادمین معتبر نیست.");
  }

  return prisma.$transaction(
    async (tx) => {
      // 1. Lock the order row first.
      // Payment operations must follow the same lock order.
      const lockedOrders = await tx.$queryRaw`
        SELECT id
        FROM "Order"
        WHERE id = ${id}
        FOR UPDATE
      `;

      if (lockedOrders.length === 0) {
        throw createError("سفارش موردنظر پیدا نشد.", 404);
      }

      // 2. Read the order after acquiring its lock.
      const order = await tx.order.findUnique({
        where: {
          id,
        },
        include: {
          items: true,
        },
      });

      if (!order) {
        throw createError("سفارش موردنظر پیدا نشد.", 404);
      }

      // 3. Cancellation is allowed only before successful payment.
      if (status === "CANCELLED") {
        if (
          order.status !== "PENDING_PAYMENT" ||
          order.paymentStatus !== "PENDING"
        ) {
          throw createError(
            "لغو این سفارش از این مسیر مجاز نیست. سفارش پرداخت‌شده باید از فرآیند لغو و بازپرداخت عبور کند.",
          );
        }

        const variantIds = [
          ...new Set(order.items.map((item) => item.variantId)),
        ].sort((a, b) => a - b);

        if (variantIds.length > 0) {
          // 4. Lock all related variants in a consistent order.
          const lockedVariants = await tx.$queryRaw`
            SELECT id
            FROM "ProductVariant"
            WHERE id IN (${Prisma.join(variantIds)})
            ORDER BY id
            FOR UPDATE
          `;

          if (lockedVariants.length !== variantIds.length) {
            throw createError("یکی از واریانت‌های سفارش پیدا نشد.", 409);
          }
        }

        // 5. Release reserved inventory.
        for (const item of order.items) {
          const variant = await tx.productVariant.findUnique({
            where: {
              id: item.variantId,
            },
            select: {
              reservedStock: true,
            },
          });

          if (!variant || variant.reservedStock < item.quantity) {
            throw createError(
              "موجودی رزروشده این سفارش با اطلاعات انبار مطابقت ندارد.",
              409,
            );
          }

          await tx.productVariant.update({
            where: {
              id: item.variantId,
            },
            data: {
              reservedStock: {
                decrement: item.quantity,
              },
            },
          });
        }

        // 6. Mark the order as cancelled.
        return tx.order.update({
          where: {
            id,
          },
          data: {
            status: "CANCELLED",
            cancelledAt: new Date(),
            reservationExpiresAt: null,
            cancelReason:
              typeof adminNote === "string" && adminNote.trim()
                ? adminNote.trim()
                : "لغو توسط مدیر",
            adminNote: adminNote === undefined ? undefined : adminNote.trim(),
          },
          include: {
            items: true,
          },
        });
      }

      // 7. Validate normal order status transitions.
      const allowedNextStatuses = allowedTransitions[order.status] || [];

      if (!allowedNextStatuses.includes(status)) {
        throw createError(
          `تغییر وضعیت سفارش از ${order.status} به ${status} مجاز نیست.`,
        );
      }

      if (status === "SHIPPED" && (!trackingCode || !trackingCode.trim())) {
        throw createError("برای ارسال سفارش، کد رهگیری الزامی است.");
      }

      const updateData = {
        status,
      };

      if (status === "SHIPPED") {
        updateData.shippedAt = new Date();
        updateData.trackingCode = trackingCode.trim();
      }

      if (status === "DELIVERED") {
        updateData.deliveredAt = new Date();
      }

      if (adminNote !== undefined) {
        updateData.adminNote = adminNote.trim();
      }

      return tx.order.update({
        where: {
          id,
        },
        data: updateData,
        include: {
          items: true,
        },
      });
    },
    {
      maxWait: 5000,
      timeout: 15000,
    },
  );
}

module.exports = {
  createOrder,
  getUserOrders,
  getUserOrderStats,
  getUserOrderById,
  getAllOrders,
  getAdminOrderById,
  updateOrderStatus,
};
