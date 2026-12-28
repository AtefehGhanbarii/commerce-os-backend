const test = require("node:test");
const assert = require("node:assert/strict");

const {
  createPaymentGatewayConfigService,
  validateGatewayInput,
} = require("../src/services/payment-gateway-config.service");

class TestGateway {
  constructor({ config, credentials }) {
    if (config.environment !== "SANDBOX" || credentials?.secret !== "x".repeat(32)) {
      throw new Error("Invalid test gateway configuration");
    }
  }
}

const adaptersRegistry = { MOCK: TestGateway };
const credentials = { secret: "x".repeat(32) };

test("gateway input rejects providers without a registered adapter", () => {
  assert.throws(
    () => validateGatewayInput({
      code: "zarinpal",
      displayName: "زرین‌پال",
      provider: "ZARINPAL",
    }, { adaptersRegistry }),
    (error) => error.statusCode === 400,
  );
});

test("gateway input rejects a default inactive gateway", () => {
  assert.throws(
    () => validateGatewayInput({
      code: "mock-test",
      displayName: "درگاه آزمایشی",
      provider: "MOCK",
      isActive: false,
      isDefault: true,
    }, { adaptersRegistry }),
    (error) => error.statusCode === 400,
  );
});

test("creating a gateway encrypts credentials and never returns them", async () => {
  let stored;
  let clearedDefaults = false;
  const database = {
    $transaction: async (callback) => callback({
      paymentGatewayConfig: {
        updateMany: async () => {
          clearedDefaults = true;
          return { count: 0 };
        },
        create: async ({ data }) => {
          stored = { id: 1, ...data };
          return stored;
        },
      },
    }),
  };

  const service = createPaymentGatewayConfigService({
    database,
    adaptersRegistry,
    encrypt: (value) => `encrypted:${value.secret.length}`,
  });

  const result = await service.create({
    code: "mock-test",
    displayName: "درگاه آزمایشی",
    provider: "MOCK",
    environment: "SANDBOX",
    isActive: true,
    isDefault: true,
    credentials,
  });

  assert.equal(clearedDefaults, true);
  assert.equal(stored.credentialsEncrypted, "encrypted:32");
  assert.equal(result.hasCredentials, true);
  assert.equal("credentialsEncrypted" in result, false);
  assert.equal("credentials" in result, false);
  assert.equal(result.isDefault, true);
});

test("creating a default gateway without activating it is rejected", async () => {
  const service = createPaymentGatewayConfigService({
    database: {},
    adaptersRegistry,
    encrypt: () => "encrypted",
  });

  await assert.rejects(
    service.create({
      code: "mock-test",
      displayName: "درگاه آزمایشی",
      provider: "MOCK",
      credentials,
      isDefault: true,
    }),
    (error) => error.statusCode === 400,
  );
});

test("gateway listing exposes credential presence but not encrypted values", async () => {
  const service = createPaymentGatewayConfigService({
    database: {
      paymentGatewayConfig: {
        findMany: async () => [{
          id: 1,
          code: "mock-test",
          credentialsEncrypted: "encrypted-secret",
          isActive: true,
        }],
      },
    },
    adaptersRegistry,
  });

  const result = await service.getAll();

  assert.equal(result[0].hasCredentials, true);
  assert.equal("credentialsEncrypted" in result[0], false);
});
