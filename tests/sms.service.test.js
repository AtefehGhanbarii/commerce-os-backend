const test = require("node:test");
const assert = require("node:assert/strict");
const smsService = require("../src/services/sms.service");

test("Kavenegar VerifyLookup sends OTP using the approved template", async () => {
  const previous = {
    provider: process.env.SMS_PROVIDER,
    apiKey: process.env.KAVENEGAR_API_KEY,
    template: process.env.KAVENEGAR_VERIFY_TEMPLATE,
    fetch: global.fetch,
    nodeEnv: process.env.NODE_ENV,
  };

  let requestedUrl;
  let requestedOptions;
  try {
    process.env.SMS_PROVIDER = "kavenegar";
    process.env.KAVENEGAR_API_KEY = "test-api-key";
    process.env.KAVENEGAR_VERIFY_TEMPLATE = "commerce_login";
    process.env.NODE_ENV = "test";
    global.fetch = async (url, options) => {
      requestedUrl = new URL(url);
      requestedOptions = options;
      return { ok: true, json: async () => ({ return: { status: 200 } }) };
    };

    const result = await smsService.sendVerificationCode("+989123456789", "123456");

    assert.deepEqual(result, { provider: "kavenegar", accepted: true });
    assert.equal(requestedUrl.hostname, "api.kavenegar.com");
    assert.equal(requestedUrl.pathname, "/v1/test-api-key/verify/lookup.json");
    assert.equal(requestedUrl.searchParams.get("receptor"), "09123456789");
    assert.equal(requestedUrl.searchParams.get("token"), "123456");
    assert.equal(requestedUrl.searchParams.get("template"), "commerce_login");
    assert.equal(requestedUrl.searchParams.get("type"), "sms");
    assert.equal(requestedOptions.method, "GET");
  } finally {
    global.fetch = previous.fetch;
    for (const [key, value] of [
      ["SMS_PROVIDER", previous.provider],
      ["KAVENEGAR_API_KEY", previous.apiKey],
      ["KAVENEGAR_VERIFY_TEMPLATE", previous.template],
      ["NODE_ENV", previous.nodeEnv],
    ]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Kavenegar provider rejects missing credentials without calling the API", async () => {
  const previous = {
    provider: process.env.SMS_PROVIDER,
    apiKey: process.env.KAVENEGAR_API_KEY,
    template: process.env.KAVENEGAR_VERIFY_TEMPLATE,
  };
  try {
    process.env.SMS_PROVIDER = "kavenegar";
    delete process.env.KAVENEGAR_API_KEY;
    delete process.env.KAVENEGAR_VERIFY_TEMPLATE;
    await assert.rejects(
      smsService.sendVerificationCode("+989123456789", "123456"),
      (error) => error.statusCode === 503,
    );
  } finally {
    for (const [key, value] of [
      ["SMS_PROVIDER", previous.provider],
      ["KAVENEGAR_API_KEY", previous.apiKey],
      ["KAVENEGAR_VERIFY_TEMPLATE", previous.template],
    ]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Kavenegar API errors are not passed through to the client", async () => {
  const previous = {
    provider: process.env.SMS_PROVIDER,
    apiKey: process.env.KAVENEGAR_API_KEY,
    template: process.env.KAVENEGAR_VERIFY_TEMPLATE,
    fetch: global.fetch,
  };
  try {
    process.env.SMS_PROVIDER = "kavenegar";
    process.env.KAVENEGAR_API_KEY = "test-api-key";
    process.env.KAVENEGAR_VERIFY_TEMPLATE = "commerce_login";
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ return: { status: 401, message: "private provider detail" } }),
    });
    await assert.rejects(
      smsService.sendVerificationCode("+989123456789", "123456"),
      (error) => error.statusCode === 502 && !error.message.includes("private provider detail"),
    );
  } finally {
    global.fetch = previous.fetch;
    for (const [key, value] of [
      ["SMS_PROVIDER", previous.provider],
      ["KAVENEGAR_API_KEY", previous.apiKey],
      ["KAVENEGAR_VERIFY_TEMPLATE", previous.template],
    ]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("mock SMS is disabled in production", async () => {
  const previous = {
    provider: process.env.SMS_PROVIDER,
    nodeEnv: process.env.NODE_ENV,
  };
  try {
    process.env.SMS_PROVIDER = "mock";
    process.env.NODE_ENV = "production";
    await assert.rejects(
      smsService.sendVerificationCode("+989123456789", "123456"),
      (error) => error.statusCode === 503,
    );
  } finally {
    if (previous.provider === undefined) delete process.env.SMS_PROVIDER;
    else process.env.SMS_PROVIDER = previous.provider;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
  }
});
