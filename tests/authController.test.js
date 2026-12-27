const test = require("node:test");
const assert = require("node:assert/strict");

const authService = require("../src/services/auth.service");
const authController = require("../src/controllers/auth.controller");
const { getClearAuthCookieOptions } = require("../src/config/auth-cookie");

const {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
} = require("../src/config/auth-cookie");

function createMockResponse() {
  return {
    statusCode: null,
    responseBody: null,
    cookieData: null,
    clearedCookie: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.responseBody = data;
      return this;
    },

    cookie(name, value, options) {
      this.cookieData = { name, value, options };
      return this;
    },

    clearCookie(name, options) {
      this.clearedCookie = { name, options };
      return this;
    },
  };
}

test("ثبت‌نام با اطلاعات نامعتبر باید پاسخ 400 بدهد", async () => {
  const originalRegisterUser = authService.registerUser;

  try {
    let serviceCalled = false;

    authService.registerUser = async () => {
      serviceCalled = true;
    };

    const req = {
      body: {
        name: "",
        email: "test@example.com",
        password: "password123",
      },
    };

    const res = createMockResponse();
    let nextError = null;

    await authController.register(req, res, (error) => {
      nextError = error;
    });

    assert.equal(res.statusCode, 400);
    assert.equal(serviceCalled, false);
    assert.equal(nextError, null);
  } finally {
    authService.registerUser = originalRegisterUser;
  }
});

test("ثبت‌نام با رمز کوتاه باید پاسخ 400 بدهد", async () => {
  const originalRegisterUser = authService.registerUser;

  try {
    let serviceCalled = false;

    authService.registerUser = async () => {
      serviceCalled = true;
    };

    const req = {
      body: {
        name: "Test User",
        email: "test@example.com",
        password: "1234567",
      },
    };

    const res = createMockResponse();

    await authController.register(req, res, () => {});

    assert.equal(res.statusCode, 400);
    assert.equal(serviceCalled, false);
  } finally {
    authService.registerUser = originalRegisterUser;
  }
});

test("ثبت‌نام معتبر باید پاسخ 201 و اطلاعات کاربر برگرداند", async () => {
  const originalRegisterUser = authService.registerUser;

  const fakeUser = {
    id: 20,
    name: "Test User",
    email: "test@example.com",
    role: "USER",
  };

  try {
    let receivedData;

    authService.registerUser = async (data) => {
      receivedData = data;
      return fakeUser;
    };

    const req = {
      body: {
        name: "Test User",
        email: "test@example.com",
        password: "password123",
      },
    };

    const res = createMockResponse();

    await authController.register(req, res, () => {});

    assert.equal(res.statusCode, 201);
    assert.deepEqual(receivedData, req.body);
    assert.deepEqual(res.responseBody.data, fakeUser);
  } finally {
    authService.registerUser = originalRegisterUser;
  }
});

test("ورود با اطلاعات ناقص باید پاسخ 400 بدهد", async () => {
  const originalLoginUser = authService.loginUser;

  try {
    let serviceCalled = false;

    authService.loginUser = async () => {
      serviceCalled = true;
    };

    const req = {
      body: {
        email: "",
        password: "password123",
      },
    };

    const res = createMockResponse();

    await authController.login(req, res, () => {});

    assert.equal(res.statusCode, 400);
    assert.equal(serviceCalled, false);
  } finally {
    authService.loginUser = originalLoginUser;
  }
});

test("ورود موفق باید کوکی امن و اطلاعات کاربر را برگرداند", async () => {
  const originalLoginUser = authService.loginUser;

  const fakeResult = {
    user: {
      id: 10,
      name: "Test User",
      email: "test@example.com",
      role: "USER",
    },
    token: "fake-jwt-token",
  };

  try {
    authService.loginUser = async () => fakeResult;

    const req = {
      body: {
        email: "test@example.com",
        password: "password123",
      },
    };

    const res = createMockResponse();

    await authController.login(req, res, () => {});

    assert.equal(res.statusCode, 200);

    assert.deepEqual(res.responseBody.data.user, fakeResult.user);

    assert.equal(res.cookieData.name, AUTH_COOKIE_NAME);
    assert.equal(res.cookieData.value, fakeResult.token);

    assert.deepEqual(res.cookieData.options, getAuthCookieOptions());

    assert.equal(res.cookieData.options.httpOnly, true);
  } finally {
    authService.loginUser = originalLoginUser;
  }
});

test("دریافت اطلاعات کاربر باید پاسخ 200 برگرداند", async () => {
  const originalGetUserById = authService.getUserById;

  const fakeUser = {
    id: 10,
    name: "Test User",
    email: "test@example.com",
    role: "USER",
  };

  try {
    let receivedId;

    authService.getUserById = async (id) => {
      receivedId = id;
      return fakeUser;
    };

    const req = {
      user: { id: 10 },
    };

    const res = createMockResponse();

    await authController.getMe(req, res, () => {});

    assert.equal(receivedId, 10);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.responseBody.data, fakeUser);
  } finally {
    authService.getUserById = originalGetUserById;
  }
});

test("خروج موفق باید نشست کاربر را باطل و کوکی را پاک کند", async () => {
  const originalRevokeUserSessions = authService.revokeUserSessions;

  try {
    let receivedId;

    authService.revokeUserSessions = async (id) => {
      receivedId = id;
    };

    const req = {
      user: { id: 10 },
    };

    const res = createMockResponse();

    await authController.logout(req, res, () => {});

    assert.equal(receivedId, 10);
    assert.equal(res.statusCode, 200);

    assert.equal(res.clearedCookie.name, AUTH_COOKIE_NAME);

    assert.deepEqual(res.clearedCookie.options, getClearAuthCookieOptions());
  } finally {
    authService.revokeUserSessions = originalRevokeUserSessions;
  }
});

test("در صورت خطای ابطال نشست باید خطا به next منتقل شود", async () => {
  const originalRevokeUserSessions = authService.revokeUserSessions;

  try {
    const fakeError = new Error("Database error");

    authService.revokeUserSessions = async () => {
      throw fakeError;
    };

    const req = {
      user: { id: 10 },
    };

    const res = createMockResponse();
    let receivedError;

    await authController.logout(req, res, (error) => {
      receivedError = error;
    });

    assert.equal(receivedError, fakeError);
    assert.equal(res.clearedCookie, null);
  } finally {
    authService.revokeUserSessions = originalRevokeUserSessions;
  }
});

test("درخواست کد ورود باید سرویس OTP را با هدف LOGIN فراخوانی کند", async () => {
  const originalRequestOtp = authService.requestPhoneOtp;
  try {
    let received;
    authService.requestPhoneOtp = async (...args) => {
      received = args;
      return { phone: "+989123456789", expiresIn: 120, accepted: true, developmentCode: "123456" };
    };

    const req = { body: { phone: "09123456789" } };
    const res = createMockResponse();
    await authController.requestOtp(req, res, () => {});

    assert.deepEqual(received, ["09123456789", "LOGIN"]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.responseBody.data.developmentCode, "123456");
  } finally {
    authService.requestPhoneOtp = originalRequestOtp;
  }
});

test("تأیید کد باید کوکی ورود را تنظیم کند", async () => {
  const originalVerifyOtp = authService.verifyPhoneOtp;
  const fakeResult = {
    user: { id: 12, name: "Test", phone: "+989123456789", role: "USER" },
    token: "otp-jwt-token",
  };
  try {
    let received;
    authService.verifyPhoneOtp = async (...args) => {
      received = args;
      return fakeResult;
    };

    const req = { body: { phone: "09123456789", code: "123456", name: "Test" } };
    const res = createMockResponse();
    await authController.verifyOtp(req, res, () => {});

    assert.deepEqual(received, ["09123456789", "123456", "Test"]);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.responseBody.data.user, fakeResult.user);
    assert.equal(res.cookieData.name, AUTH_COOKIE_NAME);
    assert.equal(res.cookieData.value, "otp-jwt-token");
  } finally {
    authService.verifyPhoneOtp = originalVerifyOtp;
  }
});

test("درخواست بازیابی رمز باید هدف PASSWORD_RESET را به سرویس بدهد", async () => {
  const originalRequestOtp = authService.requestPhoneOtp;
  try {
    let received;
    authService.requestPhoneOtp = async (...args) => {
      received = args;
      return { phone: "+989123456789", expiresIn: 120, accepted: true, developmentCode: "654321" };
    };

    const req = { body: { phone: "09123456789" } };
    const res = createMockResponse();
    await authController.requestPasswordReset(req, res, () => {});

    assert.deepEqual(received, ["09123456789", "PASSWORD_RESET"]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.responseBody.data.developmentCode, "654321");
  } finally {
    authService.requestPhoneOtp = originalRequestOtp;
  }
});

test("تغییر رمز با ورودی معتبر باید سرویس بازیابی را فراخوانی کند", async () => {
  const originalResetPassword = authService.resetPasswordWithOtp;
  try {
    let received;
    authService.resetPasswordWithOtp = async (...args) => {
      received = args;
      return { message: "رمز عبور با موفقیت تغییر کرد." };
    };

    const req = { body: { phone: "09123456789", code: "123456", newPassword: "NewPass123" } };
    const res = createMockResponse();
    await authController.resetPassword(req, res, () => {});

    assert.deepEqual(received, ["09123456789", "123456", "NewPass123"]);
    assert.equal(res.statusCode, 200);
  } finally {
    authService.resetPasswordWithOtp = originalResetPassword;
  }
});
