const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { loginUser, registerUser } = require("../src/services/auth.service");
const prisma = require("../src/lib/prisma");

// رمز آزمایشی را با bcrypt هش می‌کنیم
const passwordHash = bcrypt.hashSync("correct-password", 4);

const fakeUser = {
  id: 10,
  name: "Test User",
  email: "test@example.com",
  role: "USER",
  passwordHash,
  tokenVersion: 0,
  createdAt: new Date("2026-01-01"),
};

test("ورود با اطلاعات صحیح باید کاربر و توکن برگرداند", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFindUnique = prisma.user.findUnique;

  try {
    process.env.JWT_SECRET = "test-secret";

    prisma.user.findUnique = async () => fakeUser;

    const result = await loginUser({
      email: " TEST@EXAMPLE.COM ",
      password: "correct-password",
    });

    assert.deepEqual(result.user, {
      id: fakeUser.id,
      name: fakeUser.name,
      email: fakeUser.email,
      phone: null,
      role: fakeUser.role,
      createdAt: fakeUser.createdAt,
    });

    assert.equal(typeof result.token, "string");

    const decoded = jwt.verify(result.token, "test-secret");

    assert.equal(decoded.sub, String(fakeUser.id));
    assert.equal(decoded.ver, fakeUser.tokenVersion);

    // رمز عبور نباید در اطلاعات خروجی باشد
    assert.equal(result.user.passwordHash, undefined);
  } finally {
    prisma.user.findUnique = originalFindUnique;

    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("ورود با ایمیل ثبت‌نشده باید خطای 401 بدهد", async () => {
  const originalFindUnique = prisma.user.findUnique;

  try {
    prisma.user.findUnique = async () => null;

    await assert.rejects(
      loginUser({
        email: "unknown@example.com",
        password: "correct-password",
      }),
      (error) => {
        assert.equal(error.statusCode, 401);
        assert.equal(error.message, "ایمیل یا رمز عبور اشتباه است.");
        return true;
      },
    );
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test("ورود با رمز عبور اشتباه باید خطای 401 بدهد", async () => {
  const originalFindUnique = prisma.user.findUnique;

  try {
    prisma.user.findUnique = async () => fakeUser;

    await assert.rejects(
      loginUser({
        email: fakeUser.email,
        password: "wrong-password",
      }),
      (error) => {
        assert.equal(error.statusCode, 401);
        assert.equal(error.message, "ایمیل یا رمز عبور اشتباه است.");
        return true;
      },
    );
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test("در صورت نبودن JWT_SECRET نباید ورود انجام شود", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFindUnique = prisma.user.findUnique;

  try {
    delete process.env.JWT_SECRET;

    prisma.user.findUnique = async () => fakeUser;

    await assert.rejects(
      loginUser({
        email: fakeUser.email,
        password: "correct-password",
      }),
      /JWT_SECRET/,
    );
  } finally {
    prisma.user.findUnique = originalFindUnique;

    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("ثبت‌نام موفق باید کاربر را با ایمیل استاندارد و رمز هش‌شده ایجاد کند", async () => {
  const originalFindUnique = prisma.user.findUnique;
  const originalCreate = prisma.user.create;

  let createdData;

  const fakeCreatedUser = {
    id: 20,
    name: "New User",
    email: "new@example.com",
    role: "USER",
    createdAt: new Date("2026-01-01"),
  };

  try {
    prisma.user.findUnique = async ({ where }) => {
      assert.equal(where.email, "new@example.com");
      return null;
    };

    prisma.user.create = async ({ data }) => {
      createdData = data;
      return fakeCreatedUser;
    };

    const result = await registerUser({
      name: " New User ",
      email: " NEW@EXAMPLE.COM ",
      password: "new-password",
    });

    assert.deepEqual(result, fakeCreatedUser);

    assert.equal(createdData.name, "New User");
    assert.equal(createdData.email, "new@example.com");

    assert.notEqual(createdData.passwordHash, "new-password");

    assert.equal(
      await bcrypt.compare("new-password", createdData.passwordHash),
      true,
    );
  } finally {
    prisma.user.findUnique = originalFindUnique;
    prisma.user.create = originalCreate;
  }
});

test("ثبت‌نام با ایمیل تکراری باید خطای 409 بدهد", async () => {
  const originalFindUnique = prisma.user.findUnique;
  const originalCreate = prisma.user.create;

  let createCalled = false;

  try {
    prisma.user.findUnique = async () => fakeUser;

    prisma.user.create = async () => {
      createCalled = true;
    };

    await assert.rejects(
      registerUser({
        name: "Another User",
        email: "TEST@EXAMPLE.COM",
        password: "new-password",
      }),
      (error) => {
        assert.equal(error.statusCode, 409);
        assert.equal(error.message, "این ایمیل قبلاً ثبت‌نام کرده است.");
        return true;
      },
    );

    assert.equal(createCalled, false);
  } finally {
    prisma.user.findUnique = originalFindUnique;
    prisma.user.create = originalCreate;
  }
});
