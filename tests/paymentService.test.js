const test = require("node:test");
const assert = require("node:assert/strict");

const { createPaymentService } = require("../src/services/payment.service");

// وابستگی‌های ساده آزمایشی؛
// در این تست‌ها قرار نیست به دیتابیس یا درگاه وصل شویم.
function createService() {
  return createPaymentService({
    prisma: {},
    gatewayFactory: {},
  });
}

test("ساخت سرویس پرداخت بدون Prisma باید خطا بدهد", () => {
  assert.throws(
    () =>
      createPaymentService({
        gatewayFactory: {},
      }),
    /Prisma client is required/,
  );
});

test("ساخت سرویس پرداخت بدون Gateway Factory باید خطا بدهد", () => {
  assert.throws(
    () =>
      createPaymentService({
        prisma: {},
      }),
    /Gateway factory is required/,
  );
});

test("ایجاد پرداخت با شناسه کاربر نامعتبر باید رد شود", async () => {
  const service = createService();

  await assert.rejects(
    service.createPayment({
      userId: 0,
      orderId: 1,
      callbackUrl: "http://localhost:3000/callback",
    }),
    (error) => error.statusCode === 400,
  );
});

test("ایجاد پرداخت با شناسه سفارش نامعتبر باید رد شود", async () => {
  const service = createService();

  await assert.rejects(
    service.createPayment({
      userId: 1,
      orderId: -1,
      callbackUrl: "http://localhost:3000/callback",
    }),
    (error) => error.statusCode === 400,
  );
});

test("ایجاد پرداخت با آدرس بازگشت نامعتبر باید رد شود", async () => {
  const service = createService();

  await assert.rejects(
    service.createPayment({
      userId: 1,
      orderId: 1,
      callbackUrl: "javascript:alert(1)",
    }),
    (error) => error.statusCode === 400,
  );
});

test("تأیید پرداخت با شناسه نامعتبر باید رد شود", async () => {
  const service = createService();

  await assert.rejects(
    service.verifyPayment({
      paymentId: 0,
    }),
    (error) => error.statusCode === 400,
  );
});

test("پرداخت ناموفق نباید موجودی انبار را تغییر دهد", async () => {
  const payment = {
    id: 1,
    orderId: 10,
    gatewayConfigId: 2,
    amount: 100000,
    status: "PENDING",
    order: {
      id: 10,
      userId: 5,
      status: "PENDING_PAYMENT",
      paymentStatus: "PENDING",
      items: [],
    },
  };

  const prisma = {
    payment: {
      findUnique: async () => payment,

      update: async ({ data }) => {
        Object.assign(payment, data);
        return payment;
      },
    },

    $transaction: async (callback) => {
      const tx = {
        $queryRaw: async () => [{ id: 1 }],

        payment: {
          findUnique: async () => payment,

          update: async ({ data }) => {
            Object.assign(payment, data);
            return payment;
          },
        },
      };

      return callback(tx);
    },
  };

  const gatewayFactory = {
    getGatewayById: async () => ({
      verifyPayment: async () => ({
        success: false,
        outcome: "FAILED",
      }),
    }),
  };

  const service = createPaymentService({
    prisma,
    gatewayFactory,
  });

  const result = await service.verifyPayment({
    paymentId: 1,
    userId: 5,
    callbackData: {},
  });

  assert.equal(result.success, false);
  assert.equal(payment.status, "FAILED");

  // پرداخت ناموفق نباید عملیات تغییر موجودی انجام دهد.پرداخت ناموفق باعث تأیید سفارش نشده است
  assert.equal(payment.order.status, "PENDING_PAYMENT");
  assert.equal(payment.order.paymentStatus, "PENDING");
});

test("پرداخت موفق باید سفارش را تأیید و موجودی انبار را کاهش دهد", async () => {
  const payment = {
    id: 1,
    orderId: 10,
    gatewayConfigId: 2,
    amount: 200000,
    status: "PENDING",
  };

  const order = {
    id: 10,
    userId: 5,
    totalAmount: 200000,
    status: "PENDING_PAYMENT",
    paymentStatus: "PENDING",
    reservationExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    items: [
      {
        id: 1,
        variantId: 7,
        quantity: 2,
      },
    ],
  };

  payment.order = order;

  const variant = {
    id: 7,
    stock: 10,
    reservedStock: 2,
  };

  const movements = [];

  const prisma = {
    payment: {
      findUnique: async () => payment,
    },

    $transaction: async (callback) => {
      const tx = {
        $queryRaw: async () => [{ id: 7 }],

        payment: {
          findUnique: async () => payment,

          update: async ({ data }) => {
            Object.assign(payment, data);
            return payment;
          },
        },

        order: {
          findUnique: async () => order,

          update: async ({ data }) => {
            Object.assign(order, data);
            return order;
          },
        },

        productVariant: {
          findMany: async () => [variant],

          update: async ({ data }) => {
            Object.assign(variant, data);
            return variant;
          },
        },

        inventoryMovement: {
          create: async ({ data }) => {
            movements.push(data);
            return data;
          },
        },
      };

      return callback(tx);
    },
  };

  const gatewayFactory = {
    getGatewayById: async () => ({
      verifyPayment: async () => ({
        success: true,
        amount: 200000,
        transactionId: "TEST-TRANSACTION-001",
      }),
    }),
  };

  const service = createPaymentService({
    prisma,
    gatewayFactory,
  });

  const result = await service.verifyPayment({
    paymentId: 1,
    userId: 5,
    callbackData: {},
  });

  assert.equal(result.success, true);

  // بررسی وضعیت پرداخت
  assert.equal(payment.status, "SUCCESS");
  assert.equal(payment.transactionId, "TEST-TRANSACTION-001");

  // بررسی وضعیت سفارش
  assert.equal(order.status, "CONFIRMED");
  assert.equal(order.paymentStatus, "SUCCESS");

  // بررسی موجودی انبار
  assert.equal(variant.stock, 8);
  assert.equal(variant.reservedStock, 0);

  // بررسی ثبت گردش انبار
  assert.equal(movements.length, 1);
  assert.equal(movements[0].type, "OUT");
  assert.equal(movements[0].quantity, 2);
});

test("تأیید مجدد پرداخت موفق نباید موجودی انبار را دوباره کاهش دهد", async () => {
  const payment = {
    id: 1,
    orderId: 10,
    gatewayConfigId: 2,
    amount: 200000,
    status: "SUCCESS",
    transactionId: "TEST-TRANSACTION-001",
    order: {
      id: 10,
      userId: 5,
      status: "CONFIRMED",
      paymentStatus: "SUCCESS",
      items: [
        {
          id: 1,
          variantId: 7,
          quantity: 2,
        },
      ],
    },
  };

  const variant = {
    id: 7,
    stock: 8,
    reservedStock: 0,
  };

  let gatewayCalled = false;

  const prisma = {
    payment: {
      findUnique: async () => payment,
    },
  };

  const gatewayFactory = {
    getGatewayById: async () => {
      gatewayCalled = true;
      throw new Error("در این سناریو نباید درگاه فراخوانی شود.");
    },
  };

  const service = createPaymentService({
    prisma,
    gatewayFactory,
  });

  const result = await service.verifyPayment({
    paymentId: 1,
    userId: 5,
    callbackData: {},
  });

  assert.equal(result.success, true);
  assert.equal(result.alreadyVerified, true);

  // درگاه نباید دوباره فراخوانی شود.
  assert.equal(gatewayCalled, false);

  // موجودی باید بدون تغییر باقی بماند.
  assert.equal(variant.stock, 8);
  assert.equal(variant.reservedStock, 0);

  // وضعیت پرداخت و سفارش هم باید ثابت بماند.
  assert.equal(payment.status, "SUCCESS");
  assert.equal(payment.order.status, "CONFIRMED");
});

test("پرداخت موفق پس از انقضای رزرو نباید سفارش را تأیید یا موجودی را تغییر دهد", async () => {
  const order = {
    id: 10,
    userId: 5,
    totalAmount: 200000,
    status: "PENDING_PAYMENT",
    paymentStatus: "PENDING",

    // زمان رزرو در گذشته است.
    reservationExpiresAt: new Date(Date.now() - 60 * 1000),

    items: [
      {
        id: 1,
        variantId: 7,
        quantity: 2,
      },
    ],
  };

  const payment = {
    id: 1,
    orderId: 10,
    gatewayConfigId: 2,
    amount: 200000,
    status: "PENDING",
    order,
  };

  const variant = {
    id: 7,
    stock: 10,
    reservedStock: 2,
  };

  const movements = [];
  let gatewayVerificationCalls = 0;

  const prisma = {
    payment: {
      findUnique: async () => payment,
    },

    $transaction: async (callback) => {
      const tx = {
        $queryRaw: async () => [{ id: 10 }],

        payment: {
          findUnique: async () => payment,

          update: async ({ data }) => {
            Object.assign(payment, data);
            return payment;
          },
        },

        order: {
          findUnique: async () => order,
        },

        productVariant: {
          findMany: async () => [variant],

          update: async ({ data }) => {
            Object.assign(variant, data);
            return variant;
          },
        },

        inventoryMovement: {
          create: async ({ data }) => {
            movements.push(data);
            return data;
          },
        },
      };

      return callback(tx);
    },
  };

  const gatewayFactory = {
    getGatewayById: async () => ({
      verifyPayment: async () => {
        gatewayVerificationCalls += 1;
        return {
          success: true,
          amount: 200000,
          transactionId: "TEST-EXPIRED-001",
        };
      },
    }),
  };

  const service = createPaymentService({
    prisma,
    gatewayFactory,
  });

  const result = await service.verifyPayment({
    paymentId: 1,
    userId: 5,
    callbackData: {},
  });

  // نتیجه باید نیازمند بررسی و تطبیق باشد.
  assert.equal(result.success, false);
  assert.equal(result.requiresReconciliation, true);

  // پرداخت نباید به‌عنوان موفق نهایی ثبت شود.
  assert.equal(payment.status, "PENDING");
  assert.equal(payment.gatewayResponse.result, "REQUIRES_RECONCILIATION");

  // سفارش نباید تأیید شود.
  assert.equal(order.status, "PENDING_PAYMENT");
  assert.equal(order.paymentStatus, "PENDING");

  // موجودی نباید تغییر کند.
  assert.equal(variant.stock, 10);
  assert.equal(variant.reservedStock, 2);

  // گردش انبار هم نباید ثبت شود.
  assert.equal(movements.length, 0);

  // Callback تکراری نباید دوباره از درگاه استعلام بگیرد.
  const repeatedResult = await service.verifyPayment({
    paymentId: 1,
    callbackData: {},
  });

  assert.equal(repeatedResult.requiresReconciliation, true);
  assert.equal(gatewayVerificationCalls, 1);
});

test("بازگشت از درگاه اشتباه نباید پرداخت را تأیید کند", async () => {
  const payment = {
    id: 1,
    orderId: 10,
    provider: "MOCK",
    status: "PENDING",
    order: { id: 10, userId: 5, items: [] },
  };

  let gatewayCalled = false;

  const service = createPaymentService({
    prisma: {
      payment: {
        findUnique: async () => payment,
      },
    },
    gatewayFactory: {
      getGatewayById: async () => {
        gatewayCalled = true;
        throw new Error("Gateway must not be called.");
      },
    },
  });

  await assert.rejects(
    service.verifyPayment({
      paymentId: 1,
      callbackData: {},
      expectedProvider: "ZARINPAL",
    }),
    (error) => error.statusCode === 409,
  );

  assert.equal(gatewayCalled, false);
});

test("ایجاد پرداخت موفق باید پرداخت در انتظار بسازد و آدرس درگاه را برگرداند", async () => {
  const order = {
    id: 10,
    userId: 5,
    totalAmount: 200000,
    status: "PENDING_PAYMENT",
    paymentStatus: "PENDING",
    reservationExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    items: [
      {
        id: 1,
        variantId: 7,
        quantity: 2,
      },
    ],
  };

  const payment = {
    id: 1,
    orderId: 10,
    gatewayConfigId: 2,
    provider: "MOCK",
    amount: 200000,
    status: "PENDING",
  };

  let paymentCreated = false;
  let gatewayCalled = false;

  const gatewayConfig = {
    id: 2,
    provider: "MOCK",
  };

  const prisma = {
    paymentGatewayConfig: {
      findMany: async () => [gatewayConfig],
    },

    $transaction: async (callback) => {
      const tx = {
        $queryRaw: async () => [{ id: 10 }],

        order: {
          findFirst: async () => order,
          findUnique: async () => order,
        },

        payment: {
          findFirst: async () => null,

          create: async ({ data }) => {
            paymentCreated = true;
            Object.assign(payment, data);
            return payment;
          },

          findUnique: async () => payment,

          update: async ({ data }) => {
            Object.assign(payment, data);
            return payment;
          },
        },
      };

      return callback(tx);
    },

    order: {
      findUnique: async () => order,
    },

    payment: {
      updateMany: async () => ({ count: 0 }),
    },
  };

  const gatewayFactory = {
    getGatewayById: async () => ({
      createPayment: async () => {
        gatewayCalled = true;

        return {
          redirectUrl: "https://gateway.example/checkout/123",
          providerReference: "TEST-REF-001",
          token: "TEST-TOKEN-001",
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        };
      },
    }),
  };

  const service = createPaymentService({
    prisma,
    gatewayFactory,
  });

  const result = await service.createPayment({
    userId: 5,
    orderId: 10,
    callbackUrl: "http://localhost:3000/payment/callback",
  });

  // پرداخت باید ساخته شده باشد.
  assert.equal(paymentCreated, true);
  assert.equal(payment.status, "PENDING");
  assert.equal(payment.amount, 200000);
  assert.equal(payment.orderId, 10);

  // درگاه باید فراخوانی شده باشد.
  assert.equal(gatewayCalled, true);

  // اطلاعات درگاه باید روی پرداخت ذخیره شده باشد.
  assert.equal(payment.authority, "TEST-REF-001");

  // آدرس انتقال به درگاه باید برگردد.
  assert.equal(result.redirectUrl, "https://gateway.example/checkout/123");

  assert.equal(result.payment.id, 1);
  assert.equal(result.token, "TEST-TOKEN-001");
});


test("درگاه واقعی باید callback را به مسیر عمومی بک‌اند با شناسه پرداخت دریافت کند", async () => {
  const order = {
    id: 10,
    userId: 5,
    totalAmount: 200000,
    status: "PENDING_PAYMENT",
    paymentStatus: "PENDING",
    reservationExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    items: [],
  };

  const payment = {
    id: 1,
    orderId: 10,
    amount: 200000,
    status: "PENDING",
  };

  const gatewayConfig = {
    id: 2,
    provider: "ZARINPAL",
  };

  let receivedCallbackUrl = null;

  const prisma = {
    paymentGatewayConfig: {
      findMany: async () => [gatewayConfig],
    },
    $transaction: async (callback) => {
      const tx = {
        $queryRaw: async () => [{ id: 10 }],
        order: {
          findFirst: async () => order,
          findUnique: async () => order,
        },
        payment: {
          findFirst: async () => null,
          create: async ({ data }) => {
            Object.assign(payment, data);
            return payment;
          },
          findUnique: async () => payment,
          update: async ({ data }) => {
            Object.assign(payment, data);
            return payment;
          },
        },
      };

      return callback(tx);
    },
    order: {
      findUnique: async () => order,
    },
    payment: {
      updateMany: async () => ({ count: 0 }),
    },
  };

  const gatewayFactory = {
    getGatewayById: async () => ({
      createPayment: async ({ callbackUrl }) => {
        receivedCallbackUrl = callbackUrl;

        return {
          redirectUrl: "https://gateway.example/checkout/123",
          providerReference: "ZP-TEST-001",
        };
      },
    }),
  };

  const service = createPaymentService({ prisma, gatewayFactory });

  await service.createPayment({
    userId: 5,
    orderId: 10,
    callbackUrl: "http://localhost:3000/mock-gateway/checkout",
    providerCallbackUrl: "https://api.example/api/payments/callback/",
  });

  assert.equal(
    receivedCallbackUrl,
    "https://api.example/api/payments/callback/zarinpal?paymentId=1",
  );
});
