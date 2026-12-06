const test = require("node:test");
const assert = require("node:assert/strict");

const { authenticateToken } = require("../src/middlewares/auth.middleware");

const { AUTH_COOKIE_NAME } = require("../src/config/auth-cookie");

function createMockResponse() {
  return {
    statusCode: null,
    responseBody: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.responseBody = data;
      return this;
    },
  };
}

test("بدون توکن باید پاسخ 401 برگرداند", async () => {
  const req = {
    cookies: {},
  };

  const res = createMockResponse();
  let nextCalled = false;

  await authenticateToken(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test("در صورت نبودن JWT_SECRET باید پاسخ 500 برگرداند", async () => {
  const previousSecret = process.env.JWT_SECRET;

  try {
    delete process.env.JWT_SECRET;

    const req = {
      cookies: {
        [AUTH_COOKIE_NAME]: "some-token",
      },
    };

    const res = createMockResponse();
    let nextCalled = false;

    await authenticateToken(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 500);
    assert.equal(nextCalled, false);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("با توکن نامعتبر باید پاسخ 401 برگرداند", async () => {
  const previousSecret = process.env.JWT_SECRET;

  try {
    process.env.JWT_SECRET = "test-secret";

    const req = {
      cookies: {
        [AUTH_COOKIE_NAME]: "invalid-token",
      },
    };

    const res = createMockResponse();
    let nextCalled = false;

    await authenticateToken(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});
