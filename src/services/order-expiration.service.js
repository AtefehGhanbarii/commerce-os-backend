const { Prisma } = require("@prisma/client");

const prisma = require("../lib/prisma");

const BATCH_SIZE = 50;

function createError(message, statusCode = 409) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function expireOrder(orderId, now) {
  return prisma.$transaction(
    async (tx) => {
      // 1. Lock the order first.
      const lockedOrders = await tx.$queryRaw`
        SELECT id
        FROM "Order"
        WHERE id = ${orderId}
        FOR UPDATE
      `;

      if (lockedOrders.length === 0) {
        return "SKIPPED";
      }

      // 2. Read the latest order state after acquiring the lock.
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });

      if (
        !order ||
        order.status !== "PENDING_PAYMENT" ||
        order.paymentStatus !== "PENDING" ||
        !order.reservationExpiresAt ||
        order.reservationExpiresAt.getTime() > now.getTime()
      ) {
        return "SKIPPED";
      }

      // 3. Aggregate quantities by variant.
      const quantities = new Map();

      for (const item of order.items) {
        quantities.set(
          item.variantId,
          (quantities.get(item.variantId) || 0) + item.quantity,
        );
      }

      const variantIds = [...quantities.keys()].sort((a, b) => a - b);

      // 4. Lock variants in a consistent order.
      if (variantIds.length > 0) {
        const lockedVariants = await tx.$queryRaw`
          SELECT id
          FROM "ProductVariant"
          WHERE id IN (${Prisma.join(variantIds)})
          ORDER BY id
          FOR UPDATE
        `;

        if (lockedVariants.length !== variantIds.length) {
          throw createError(
            "یکی از واریانت‌های سفارش برای آزادسازی موجودی پیدا نشد.",
          );
        }
      }

      // 5. Read reserved stock after acquiring variant locks.
      const variants = await tx.productVariant.findMany({
        where: {
          id: { in: variantIds },
        },
        select: {
          id: true,
          reservedStock: true,
        },
      });

      const variantMap = new Map(
        variants.map((variant) => [variant.id, variant]),
      );

      // 6. Validate all reservations before changing anything.
      for (const [variantId, quantity] of quantities) {
        const variant = variantMap.get(variantId);

        if (!variant || variant.reservedStock < quantity) {
          throw createError(
            `موجودی رزروشده واریانت ${variantId} با سفارش مطابقت ندارد.`,
          );
        }
      }

      // 7. Release reserved inventory.
      for (const [variantId, quantity] of quantities) {
        await tx.productVariant.update({
          where: { id: variantId },
          data: {
            reservedStock: {
              decrement: quantity,
            },
          },
        });
      }

      // 8. Cancel the expired order.
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "CANCELLED",
          cancelledAt: now,
          reservationExpiresAt: null,
          cancelReason: "مهلت پرداخت سفارش به پایان رسید.",
        },
      });

      // Pending payment records are intentionally not changed here.
      // A late successful gateway callback may still require reconciliation.

      return "EXPIRED";
    },
    {
      maxWait: 5000,
      timeout: 15000,
    },
  );
}

async function expirePendingOrders() {
  const now = new Date();

  const candidates = await prisma.order.findMany({
    where: {
      status: "PENDING_PAYMENT",
      paymentStatus: "PENDING",
      reservationExpiresAt: {
        lte: now,
      },
    },
    select: {
      id: true,
    },
    orderBy: {
      reservationExpiresAt: "asc",
    },
    take: BATCH_SIZE,
  });

  const result = {
    checked: candidates.length,
    expired: 0,
    skipped: 0,
    failed: 0,
  };

  for (const candidate of candidates) {
    try {
      const status = await expireOrder(candidate.id, now);

      if (status === "EXPIRED") {
        result.expired += 1;
      } else {
        result.skipped += 1;
      }
    } catch (error) {
      result.failed += 1;

      console.error(
        `[OrderExpiration] Failed to expire order ${candidate.id}:`,
        error,
      );
    }
  }

  return result;
}

module.exports = {
  expirePendingOrders,
};
