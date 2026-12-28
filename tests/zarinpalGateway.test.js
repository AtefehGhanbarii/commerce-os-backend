const test = require("node:test");
const assert = require("node:assert/strict");

const ZarinpalGateway = require("../src/gateways/zarinpal/zarinpal.gateway");

const originalFetch = globalThis.fetch;

function createGateway({ environment = "SANDBOX", merchantId } = {}) {
  return new ZarinpalGateway({
    config: {
      provider: "ZARINPAL",
      environment,
    },
    credentials: {
      merchantId:
        merchantId || "12345678-1234-1234-1234-123456789012",
    },
  });
}

function mockFetch(handler) {
  globalThis.fetch = handler;
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("تنظیمات نامعتبر پذیرنده زرین‌پال رد می‌شود", () => {
  assert.throws(
    () => createGateway({ merchantId: "invalid" }),
    (error) => error.statusCode === 500,
  );
});

test("درخواست پرداخت Sandbox مبلغ تومانی را به ریال تبدیل و آدرس بازگشت را ارسال می‌کند", async () => {
  let requestUrl;
  let requestOptions;

  mockFetch(async (url, options) => {
    requestUrl = url;
    requestOptions = options;

    return {
      ok: true,
      json: async () => ({
        data: {
          code: 100,
          authority: "A000000000000000000000000000abcdef",
        },
        errors: [],
      }),
    };
  });

  const gateway = createGateway();
  const result = await gateway.createPayment({
    payment: {
      id: 21,
      orderId: 7,
      amount: 125000,
    },
    order: {
      id: 7,
      orderNumber: "COS-0007",
      totalAmount: 125000,
      phone: "09120000000",
    },
    callbackUrl:
      "https://api.example.com/api/payments/callback/zarinpal?paymentId=21",
  });

  assert.equal(
    requestUrl,
    "https://sandbox.zarinpal.com/pg/v4/payment/request.json",
  );

  const payload = JSON.parse(requestOptions.body);

  assert.equal(payload.amount, 1250000);
  assert.equal(payload.currency, "IRR");
  assert.equal(payload.merchant_id, "12345678-1234-1234-1234-123456789012");
  assert.equal(
    payload.callback_url,
    "https://api.example.com/api/payments/callback/zarinpal?paymentId=21",
  );
  assert.equal(payload.metadata.mobile, "09120000000");

  assert.equal(
    result.redirectUrl,
    "https://sandbox.zarinpal.com/pg/StartPay/A000000000000000000000000000abcdef",
  );
  assert.equal(result.providerReference, "A000000000000000000000000000abcdef");
});

test("درخواست پرداخت Production از API و صفحه پرداخت عملیاتی استفاده می‌کند", async () => {
  let requestUrl;

  mockFetch(async (url) => {
    requestUrl = url;

    return {
      ok: true,
      json: async () => ({
        data: {
          code: 100,
          authority: "A000000000000000000000000000abcdef",
        },
        errors: [],
      }),
    };
  });

  const gateway = createGateway({ environment: "PRODUCTION" });
  const result = await gateway.createPayment({
    payment: { id: 1, orderId: 2, amount: 10000 },
    order: { id: 2, totalAmount: 10000 },
    callbackUrl: "https://api.example.com/callback",
  });

  assert.equal(
    requestUrl,
    "https://api.zarinpal.com/pg/v4/payment/request.json",
  );
  assert.equal(
    result.redirectUrl,
    "https://www.zarinpal.com/pg/StartPay/A000000000000000000000000000abcdef",
  );
});

test("بازگشت ناموفق زرین‌پال نباید درخواست Verify ارسال کند", async () => {
  let called = false;
  mockFetch(async () => {
    called = true;
    throw new Error("Should not be called");
  });

  const gateway = createGateway();
  const result = await gateway.verifyPayment({
    payment: {
      id: 21,
      amount: 125000,
      authority: "A000000000000000000000000000abcdef",
    },
    callbackData: {
      Authority: "A000000000000000000000000000abcdef",
      Status: "NOK",
    },
  });

  assert.equal(result.success, false);
  assert.equal(result.outcome, "FAILED");
  assert.equal(called, false);
});

test("Authority متفاوت از درخواست اصلی باید رد شود", async () => {
  let called = false;
  mockFetch(async () => {
    called = true;
    throw new Error("Should not be called");
  });

  const gateway = createGateway();

  await assert.rejects(
    gateway.verifyPayment({
      payment: {
        id: 21,
        amount: 125000,
        authority: "A000000000000000000000000000abcdef",
      },
      callbackData: {
        Authority: "A000000000000000000000000000different",
        Status: "OK",
      },
    }),
    (error) => error.statusCode === 409,
  );

  assert.equal(called, false);
});

test("تأیید پرداخت از سرور زرین‌پال با مبلغ ریالی و کد 100 انجام می‌شود", async () => {
  let requestUrl;
  let requestPayload;

  mockFetch(async (url, options) => {
    requestUrl = url;
    requestPayload = JSON.parse(options.body);

    return {
      ok: true,
      json: async () => ({
        data: {
          code: 100,
          ref_id: 987654321,
          fee: 2500,
          fee_type: "Merchant",
        },
        errors: [],
      }),
    };
  });

  const gateway = createGateway();
  const result = await gateway.verifyPayment({
    payment: {
      id: 21,
      amount: 125000,
      authority: "A000000000000000000000000000abcdef",
    },
    callbackData: {
      Authority: "A000000000000000000000000000abcdef",
      Status: "OK",
    },
  });

  assert.equal(
    requestUrl,
    "https://sandbox.zarinpal.com/pg/v4/payment/verify.json",
  );
  assert.equal(requestPayload.amount, 1250000);
  assert.equal(requestPayload.authority, "A000000000000000000000000000abcdef");
  assert.equal(result.success, true);
  assert.equal(result.amount, 125000);
  assert.equal(result.transactionId, "987654321");
  assert.equal(result.providerResponse.code, 100);
});

test("کد 101 زرین‌پال به‌عنوان پرداخت قبلاً تأییدشده و idempotent پذیرفته می‌شود", async () => {
  mockFetch(async () => ({
    ok: true,
    json: async () => ({
      data: {
        code: 101,
        ref_id: 987654321,
      },
      errors: [],
    }),
  }));

  const gateway = createGateway();
  const result = await gateway.verifyPayment({
    payment: {
      id: 21,
      amount: 125000,
      authority: "A000000000000000000000000000abcdef",
    },
    callbackData: {
      Authority: "A000000000000000000000000000abcdef",
      Status: "OK",
    },
  });

  assert.equal(result.success, true);
  assert.equal(result.alreadyVerified, true);
  assert.equal(result.transactionId, "987654321");
});

test("کد ناموفق Verify نباید پرداخت را موفق اعلام کند", async () => {
  mockFetch(async () => ({
    ok: true,
    json: async () => ({
      data: {
        code: -51,
      },
      errors: {
        code: -51,
        message: "Payment not verified",
      },
    }),
  }));

  const gateway = createGateway();

  await assert.rejects(
    gateway.verifyPayment({
      payment: {
        id: 21,
        amount: 125000,
        authority: "A000000000000000000000000000abcdef",
      },
      callbackData: {
        Authority: "A000000000000000000000000000abcdef",
        Status: "OK",
      },
    }),
    (error) => error.statusCode === 409,
  );
});

test("مبلغی که پس از تبدیل به ریال از محدوده امن خارج شود رد می‌شود", async () => {
  const gateway = createGateway();

  assert.throws(
    () => gateway.toRial(Number.MAX_SAFE_INTEGER),
    (error) => error.statusCode === 502,
  );
});
