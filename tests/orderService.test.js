const test = require("node:test");
const assert = require("node:assert/strict");

const { createOrder } = require("../src/services/order.service");

test("ایجاد سفارش با شناسه آدرس نامعتبر باید رد شود", async () => {
  await assert.rejects(
    createOrder(1, {
      addressId: 0,
      items: [{ variantId: 1, quantity: 1 }],
    }),
    (error) => error.statusCode === 400,
  );
});

test("ایجاد سفارش با سبد خرید خالی باید رد شود", async () => {
  await assert.rejects(
    createOrder(1, {
      addressId: 1,
      items: [],
    }),
    (error) => error.message === "سبد خرید خالی است.",
  );
});

test("ایجاد سفارش با تعداد نامعتبر محصول باید رد شود", async () => {
  await assert.rejects(
    createOrder(1, {
      addressId: 1,
      items: [{ variantId: 1, quantity: 0 }],
    }),
    (error) => error.statusCode === 400,
  );
});

test("یک واریانت نباید در سفارش تکرار شود", async () => {
  await assert.rejects(
    createOrder(1, {
      addressId: 1,
      items: [
        { variantId: 1, quantity: 1 },
        { variantId: 1, quantity: 2 },
      ],
    }),
    (error) => error.message.includes("نباید چند بار"),
  );
});

test("توضیحات بیش از حد مجاز سفارش باید رد شود", async () => {
  await assert.rejects(
    createOrder(1, {
      addressId: 1,
      items: [{ variantId: 1, quantity: 1 }],
      customerNote: "ت".repeat(2001),
    }),
    (error) => error.statusCode === 400,
  );
});
