const { Prisma } = require("@prisma/client");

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

function createPaymentService({ prisma, gatewayFactory }) {
  if (!prisma) {
    throw new Error("Prisma client is required.");
  }

  if (!gatewayFactory) {
    throw new Error("Gateway factory is required.");
  }

  // ============================================
  // HELPERS
  // ============================================

  async function getDefaultGatewayConfig() {
    const configs = await prisma.paymentGatewayConfig.findMany({
      where: {
        isActive: true,
        isDefault: true,
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      take: 2,
    });

    if (configs.length === 0) {
      throw createError("درگاه پرداخت پیش‌فرض تنظیم نشده است.", 503);
    }

    if (configs.length > 1) {
      throw createError(
        "بیش از یک درگاه پرداخت به‌عنوان درگاه پیش‌فرض تنظیم شده است.",
        500,
      );
    }

    return configs[0];
  }

  async function lockOrder(tx, orderId) {
    const rows = await tx.$queryRaw`
      SELECT id
      FROM "Order"
      WHERE id = ${orderId}
      FOR UPDATE
    `;

    if (rows.length === 0) {
      throw createError("سفارش موردنظر پیدا نشد.", 404);
    }
  }

  async function lockPayment(tx, paymentId) {
    const rows = await tx.$queryRaw`
      SELECT id
      FROM "Payment"
      WHERE id = ${paymentId}
      FOR UPDATE
    `;

    if (rows.length === 0) {
      throw createError("رکورد پرداخت پیدا نشد.", 404);
    }
  }

  function isReservationValid(order) {
    return (
      order.status === "PENDING_PAYMENT" &&
      order.paymentStatus === "PENDING" &&
      order.reservationExpiresAt &&
      new Date(order.reservationExpiresAt).getTime() > Date.now()
    );
  }

  function validateGatewayResult(result, payment) {
    if (!result || typeof result !== "object") {
      throw createError("پاسخ درگاه پرداخت معتبر نیست.", 502);
    }

    if (result.success !== true) {
      return false;
    }

    if (
      !Number.isSafeInteger(result.amount) ||
      result.amount !== payment.amount
    ) {
      throw createError(
        "مبلغ تأییدشده توسط درگاه با مبلغ پرداخت مطابقت ندارد.",
        409,
      );
    }

    if (
      typeof result.transactionId !== "string" ||
      !result.transactionId.trim()
    ) {
      throw createError("شناسه تراکنش معتبر از درگاه دریافت نشد.", 502);
    }

    return true;
  }

  function getValidPaidAt(value) {
    const paidAt = value ? new Date(value) : new Date();

    if (Number.isNaN(paidAt.getTime())) {
      throw createError("زمان پرداخت دریافتی معتبر نیست.", 502);
    }

    return paidAt;
  }

  // ============================================
  // CREATE PAYMENT
  // ============================================

  async function createPayment({ userId, orderId, callbackUrl, providerCallbackUrl }) {
    const parsedUserId = parsePositiveId(userId, "شناسه کاربر");
    const parsedOrderId = parsePositiveId(orderId, "شناسه سفارش");

    if (typeof callbackUrl !== "string" || !callbackUrl.trim()) {
      throw createError("آدرس بازگشت از درگاه معتبر نیست.");
    }

    let parsedCallbackUrl;

    try {
      parsedCallbackUrl = new URL(callbackUrl);
    } catch {
      throw createError("آدرس بازگشت از درگاه معتبر نیست.");
    }

    if (!["http:", "https:"].includes(parsedCallbackUrl.protocol)) {
      throw createError("پروتکل آدرس بازگشت معتبر نیست.");
    }

    const gatewayConfig = await getDefaultGatewayConfig();

    let parsedProviderCallbackUrl = null;

    if (providerCallbackUrl) {
      try {
        parsedProviderCallbackUrl = new URL(providerCallbackUrl);
      } catch {
        throw createError("آدرس بازگشت سمت سرور معتبر نیست.");
      }

      if (!["http:", "https:"].includes(parsedProviderCallbackUrl.protocol)) {
        throw createError("پروتکل آدرس بازگشت سمت سرور معتبر نیست.");
      }
    }

    if (gatewayConfig.provider !== "MOCK" && !parsedProviderCallbackUrl) {
      throw createError("آدرس بازگشت درگاه روی سرور تنظیم نشده است.", 500);
    }

    const gateway = await gatewayFactory.getGatewayById(gatewayConfig.id);

    // Create a pending payment while holding the order lock.
    const payment = await prisma.$transaction(
      async (tx) => {
        await lockOrder(tx, parsedOrderId);

        const order = await tx.order.findFirst({
          where: {
            id: parsedOrderId,
            userId: parsedUserId,
          },
          include: {
            items: true,
          },
        });

        if (!order) {
          throw createError("سفارش موردنظر پیدا نشد.", 404);
        }

        if (!isReservationValid(order)) {
          throw createError(
            "این سفارش در مهلت یا وضعیت قابل پرداخت قرار ندارد.",
            409,
          );
        }

        if (
          !Number.isSafeInteger(order.totalAmount) ||
          order.totalAmount <= 0
        ) {
          throw createError("مبلغ سفارش برای پرداخت معتبر نیست.");
        }

        const existingPayment = await tx.payment.findFirst({
          where: {
            orderId: order.id,
            status: "PENDING",
          },
          select: {
            id: true,
          },
        });

        if (existingPayment) {
          throw createError(
            "برای این سفارش یک پرداخت در انتظار وجود دارد.",
            409,
          );
        }

        return tx.payment.create({
          data: {
            orderId: order.id,
            gatewayConfigId: gatewayConfig.id,
            provider: gatewayConfig.provider,
            status: "PENDING",
            amount: order.totalAmount,
          },
        });
      },
      {
        maxWait: 5000,
        timeout: 15000,
      },
    );

    try {
      const order = await prisma.order.findUnique({
        where: {
          id: parsedOrderId,
        },
        include: {
          items: true,
        },
      });

      if (!order) {
        throw createError("سفارش موردنظر پیدا نشد.", 404);
      }

      let gatewayCallbackUrl = parsedCallbackUrl;

      if (gatewayConfig.provider !== "MOCK") {
        gatewayCallbackUrl = new URL(parsedProviderCallbackUrl.toString());
        gatewayCallbackUrl.pathname = `${gatewayCallbackUrl.pathname.replace(/\\/+$/, "")}/${gatewayConfig.provider.toLowerCase()}`;
        gatewayCallbackUrl.searchParams.set("paymentId", String(payment.id));
      }

      const gatewayResult = await gateway.createPayment({
        payment,
        order,
        callbackUrl: gatewayCallbackUrl.toString(),
      });

      if (
        !gatewayResult ||
        typeof gatewayResult.redirectUrl !== "string" ||
        !gatewayResult.redirectUrl.trim() ||
        typeof gatewayResult.providerReference !== "string" ||
        !gatewayResult.providerReference.trim()
      ) {
        throw createError("پاسخ ایجاد پرداخت از درگاه معتبر نیست.", 502);
      }

      const redirectUrl = new URL(gatewayResult.redirectUrl);

      if (!["http:", "https:"].includes(redirectUrl.protocol)) {
        throw createError("آدرس انتقال به درگاه معتبر نیست.", 502);
      }

      // Recheck order state after the gateway response.
      const result = await prisma.$transaction(
        async (tx) => {
          await lockOrder(tx, parsedOrderId);
          await lockPayment(tx, payment.id);

          const currentOrder = await tx.order.findUnique({
            where: {
              id: parsedOrderId,
            },
          });

          const currentPayment = await tx.payment.findUnique({
            where: {
              id: payment.id,
            },
          });

          if (!currentPayment || currentPayment.status !== "PENDING") {
            throw createError("وضعیت پرداخت تغییر کرده است.", 409);
          }

          if (!currentOrder || !isReservationValid(currentOrder)) {
            await tx.payment.update({
              where: {
                id: payment.id,
              },
              data: {
                status: "FAILED",
                failedAt: new Date(),
                gatewayResponse: {
                  result: "NOT_REDIRECTED",
                  reason: "ORDER_NO_LONGER_PAYABLE",
                },
              },
            });

            throw createError(
              "سفارش دیگر قابل پرداخت نیست. دوباره سفارش خود را بررسی کنید.",
              409,
            );
          }

          const updatedPayment = await tx.payment.update({
            where: {
              id: payment.id,
            },
            data: {
              authority: gatewayResult.providerReference,
              gatewayResponse: {
                providerReference: gatewayResult.providerReference,
                expiresAt: gatewayResult.expiresAt
                  ? new Date(gatewayResult.expiresAt).toISOString()
                  : null,
              },
            },
          });

          return updatedPayment;
        },
        {
          maxWait: 5000,
          timeout: 15000,
        },
      );

      return {
        payment: result,
        redirectUrl: redirectUrl.toString(),
        token: gatewayResult.token || null,
        expiresAt: gatewayResult.expiresAt || null,
      };
    } catch (error) {
      await prisma.payment.updateMany({
        where: {
          id: payment.id,
          status: "PENDING",
        },
        data: {
          status: "FAILED",
          failedAt: new Date(),
        },
      });

      throw error;
    }
  }

  // ============================================
  // VERIFY PAYMENT
  // ============================================

  async function verifyPayment({ paymentId, callbackData, userId, expectedProvider }) {
    const parsedPaymentId = parsePositiveId(paymentId, "شناسه پرداخت");

    const payment = await prisma.payment.findUnique({
      where: {
        id: parsedPaymentId,
      },
      include: {
        order: {
          include: {
            items: true,
          },
        },
      },
    });

    if (!payment) {
      throw createError("رکورد پرداخت پیدا نشد.", 404);
    }

    if (
      userId !== undefined &&
      payment.order.userId !== parsePositiveId(userId, "شناسه کاربر")
    ) {
      throw createError("به این پرداخت دسترسی ندارید.", 403);
    }

    if (
      expectedProvider !== undefined &&
      payment.provider !== String(expectedProvider).toUpperCase()
    ) {
      throw createError("درگاه بازگشت با درگاه ثبت‌شده برای پرداخت مطابقت ندارد.", 409);
    }

    if (payment.status === "SUCCESS") {
      return {
        success: true,
        alreadyVerified: true,
        payment,
      };
    }

    if (payment.status !== "PENDING") {
      throw createError("این پرداخت در وضعیت قابل تأیید قرار ندارد.", 409);
    }

    if (payment.gatewayResponse?.result === "REQUIRES_RECONCILIATION") {
      return {
        success: false,
        requiresReconciliation: true,
        paymentId: payment.id,
        payment,
      };
    }

    if (!payment.gatewayConfigId) {
      throw createError("تنظیمات درگاه این پرداخت پیدا نشد.", 500);
    }

    const gateway = await gatewayFactory.getGatewayById(
      payment.gatewayConfigId,
    );

    // Gateway verification happens outside the DB transaction.
    const verification = await gateway.verifyPayment({
      payment,
      order: payment.order,
      callbackData,
    });

    const isSuccessful = validateGatewayResult(verification, payment);

    // --------------------------------------------
    // FAILED / CANCELLED
    // --------------------------------------------

    if (!isSuccessful) {
      return prisma.$transaction(
        async (tx) => {
          await lockOrder(tx, payment.orderId);
          await lockPayment(tx, payment.id);

          const currentPayment = await tx.payment.findUnique({
            where: {
              id: payment.id,
            },
          });

          if (currentPayment.status === "SUCCESS") {
            return {
              success: true,
              alreadyVerified: true,
              payment: currentPayment,
            };
          }

          if (currentPayment.status !== "PENDING") {
            throw createError("وضعیت پرداخت قبلاً تغییر کرده است.", 409);
          }

          const failedPayment = await tx.payment.update({
            where: {
              id: payment.id,
            },
            data: {
              status: "FAILED",
              failedAt: new Date(),
              gatewayResponse: {
                result:
                  verification.outcome === "CANCELLED" ? "CANCELLED" : "FAILED",
              },
            },
          });

          return {
            success: false,
            payment: failedPayment,
            orderRemainsPending: verification.outcome !== "CANCELLED",
          };
        },
        {
          maxWait: 5000,
          timeout: 15000,
        },
      );
    }

    // --------------------------------------------
    // SUCCESS
    // --------------------------------------------

    const paidAt = getValidPaidAt(verification.paidAt);

    return prisma.$transaction(
      async (tx) => {
        // Lock order first, then payment, then variants.
        await lockOrder(tx, payment.orderId);
        await lockPayment(tx, payment.id);

        const currentPayment = await tx.payment.findUnique({
          where: {
            id: payment.id,
          },
        });

        if (currentPayment.status === "SUCCESS") {
          return {
            success: true,
            alreadyVerified: true,
            payment: currentPayment,
          };
        }

        if (currentPayment.status !== "PENDING") {
          throw createError("وضعیت پرداخت قبلاً تغییر کرده است.", 409);
        }

        const order = await tx.order.findUnique({
          where: {
            id: payment.orderId,
          },
          include: {
            items: true,
          },
        });

        if (!order) {
          throw createError("سفارش موردنظر پیدا نشد.", 404);
        }

        if (
          currentPayment.amount !== order.totalAmount ||
          currentPayment.amount !== payment.amount
        ) {
          throw createError("مبلغ پرداخت با مبلغ سفارش مطابقت ندارد.", 409);
        }

        if (order.paymentStatus === "SUCCESS") {
          throw createError(
            "این سفارش قبلاً با پرداخت دیگری تسویه شده است.",
            409,
          );
        }

        // A real gateway may report success after reservation expiry.
        // Do not confirm the order or consume stock in this situation.
        if (!isReservationValid(order)) {
          await tx.payment.update({
            where: {
              id: payment.id,
            },
            data: {
              transactionId: verification.transactionId,
              paidAt,
              gatewayResponse: {
                result: "REQUIRES_RECONCILIATION",
                transactionId: verification.transactionId,
                amount: verification.amount,
                paidAt: paidAt.toISOString(),
                reason: "ORDER_RESERVATION_EXPIRED_OR_CANCELLED",
              },
            },
          });

          return {
            success: false,
            requiresReconciliation: true,
            message:
              "درگاه پرداخت را موفق اعلام کرده، اما مهلت رزرو سفارش پایان یافته یا سفارش لغو شده است. تراکنش نیازمند بررسی و تطبیق است.",
            paymentId: payment.id,
          };
        }

        const variantIds = [
          ...new Set(order.items.map((item) => item.variantId)),
        ].sort((a, b) => a - b);

        if (variantIds.length > 0) {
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

        const variants = await tx.productVariant.findMany({
          where: {
            id: {
              in: variantIds,
            },
          },
          select: {
            id: true,
            stock: true,
            reservedStock: true,
          },
        });

        const variantMap = new Map(
          variants.map((variant) => [variant.id, variant]),
        );

        for (const item of order.items) {
          const variant = variantMap.get(item.variantId);

          if (
            !variant ||
            variant.stock < item.quantity ||
            variant.reservedStock < item.quantity
          ) {
            throw createError(
              "موجودی رزروشده این سفارش با اطلاعات انبار مطابقت ندارد.",
              409,
            );
          }

          const stockBefore = variant.stock;
          const stockAfter = stockBefore - item.quantity;
          const reservedStockAfter = variant.reservedStock - item.quantity;

          await tx.productVariant.update({
            where: {
              id: item.variantId,
            },
            data: {
              stock: stockAfter,
              reservedStock: reservedStockAfter,
            },
          });

          await tx.inventoryMovement.create({
            data: {
              variantId: item.variantId,
              orderId: order.id,
              type: "OUT",
              quantity: item.quantity,
              stockBefore,
              stockAfter,
              note: "کسر موجودی بابت پرداخت موفق سفارش",
              createdById: order.userId,
            },
          });

          // Keep the in-memory map correct if an order ever contains
          // more than one line for the same variant.
          variant.stock = stockAfter;
          variant.reservedStock = reservedStockAfter;
        }

        const updatedPayment = await tx.payment.update({
          where: {
            id: payment.id,
          },
          data: {
            status: "SUCCESS",
            transactionId: verification.transactionId,
            paidAt,
            gatewayResponse: {
              result: "SUCCESS",
              transactionId: verification.transactionId,
              amount: verification.amount,
              paidAt: paidAt.toISOString(),
            },
          },
        });

        const updatedOrder = await tx.order.update({
          where: {
            id: order.id,
          },
          data: {
            status: "CONFIRMED",
            paymentStatus: "SUCCESS",
            paidAt,
            reservationExpiresAt: null,
          },
          include: {
            items: true,
          },
        });

        return {
          success: true,
          alreadyVerified: false,
          payment: updatedPayment,
          order: updatedOrder,
        };
      },
      {
        maxWait: 5000,
        timeout: 15000,
      },
    );
  }

  return {
    createPayment,
    verifyPayment,
  };
}

module.exports = {
  createPaymentService,
};
