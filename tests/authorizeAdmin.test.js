const test = require("node:test");
const assert = require("node:assert/strict");

const { authorizeAdmin } = require("../src/middlewares/authorizeAdmin");

// ابزار کمکی برای شبیه‌سازی response در Express
function createMockResponse() {
  const res = {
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

  return res;
}

test("باید کاربر وارد نشده را با پاسخ 401 رد کند", () => {
  const req = { user: null };
  const res = createMockResponse();
  let nextCalled = false;

  authorizeAdmin(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test("باید به کاربر عادی اجازه دسترسی ندهد", () => {
  const req = {
    user: {
      id: 1,
      role: "USER",
    },
  };

  const res = createMockResponse();
  let nextCalled = false;

  authorizeAdmin(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("باید به کاربر ADMIN اجازه دسترسی بدهد", () => {
  const req = {
    user: {
      id: 2,
      role: "ADMIN",
    },
  };

  const res = createMockResponse();
  let nextCalled = false;

  authorizeAdmin(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, null);
  assert.equal(nextCalled, true);
});
