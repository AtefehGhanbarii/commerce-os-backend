const test = require("node:test");
const assert = require("node:assert/strict");
const { createPaymentGatewayAdminService } = require("../src/services/payment-gateway-admin.service");
const { decryptCredentials } = require("../src/services/gateway-credentials.service");

function config(overrides = {}) {
  return {
    id: 1,
    code: "MOCK_MAIN",
    displayName: "Mock",
    provider: "MOCK",
    environment: "SANDBOX",
    isActive: false,
    isDefault: false,
    sortOrder: 0,
    credentialsEncrypted: null,
    ...overrides,
  };
}

test("gateway list never returns encrypted credential material", async () => {
  const service = createPaymentGatewayAdminService({
    prisma: {
      paymentGatewayConfig: {
        findMany: async () => [config({ credentialsEncrypted: "encrypted-value" })],
      },
    },
  });

  const [gateway] = await service.list();
  assert.equal(gateway.hasCredentials, true);
  assert.equal(gateway.supported, true);
  assert.equal("credentialsEncrypted" in gateway, false);
});

test("unsupported gateway cannot be activated", async () => {
  const service = createPaymentGatewayAdminService({ prisma: {} });
  await assert.rejects(
    service.create({
      code: "ZIBAL_MAIN",
      displayName: "Zibal",
      provider: "ZIBAL",
      environment: "SANDBOX",
      isActive: true,
    }),
    /آداپتور این درگاه هنوز پیاده‌سازی نشده است/,
  );
});

test("mock gateway requires a sufficiently long secret before activation", async () => {
  const service = createPaymentGatewayAdminService({ prisma: {} });
  await assert.rejects(
    service.create({
      code: "MOCK_MAIN",
      displayName: "Mock",
      provider: "MOCK",
      environment: "SANDBOX",
      isActive: true,
    }),
    /کلید محرمانه الزامی است/,
  );
});

test("gateway credentials are encrypted before persistence", async (t) => {
  const previousKey = process.env.PAYMENT_CREDENTIALS_KEY;
  process.env.PAYMENT_CREDENTIALS_KEY = Buffer.alloc(32, 7).toString("base64");
  t.after(() => {
    if (previousKey === undefined) delete process.env.PAYMENT_CREDENTIALS_KEY;
    else process.env.PAYMENT_CREDENTIALS_KEY = previousKey;
  });

  let persisted;
  const tx = {
    paymentGatewayConfig: {
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => {
        persisted = { id: 10, ...data, createdAt: new Date(), updatedAt: new Date() };
        return persisted;
      },
    },
  };
  const prisma = {
    $transaction: async (callback) => callback(tx),
  };
  const service = createPaymentGatewayAdminService({ prisma });
  const result = await service.create({
    code: "MOCK_MAIN",
    displayName: "Mock",
    provider: "MOCK",
    environment: "SANDBOX",
    isActive: true,
    isDefault: true,
    credentials: { mockSecret: "a".repeat(40) },
  });

  assert.ok(persisted.credentialsEncrypted);
  assert.notEqual(persisted.credentialsEncrypted, "a".repeat(40));
  assert.deepEqual(decryptCredentials(persisted.credentialsEncrypted), {
    mockSecret: "a".repeat(40),
  });
  assert.equal("credentialsEncrypted" in result, false);
  assert.equal(result.isDefault, true);
});
