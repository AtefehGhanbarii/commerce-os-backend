const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateShippingMethodInput,
  parseShippingMethodId,
} = require("../src/services/shipping-method.service");

test("اعتبارسنجی روش ارسال معتبر", () => {
  const result = validateShippingMethodInput({
    code: "POST_PISHRO",
    name: "پست پیشتاز",
    price: 250000,
    minDays: 4,
    maxDays: 7,
    isActive: true,
  });

  assert.equal(result.code, "POST_PISHRO");
  assert.equal(result.price, 250000);
  assert.equal(result.maxDays, 7);
});

test("هزینه ارسال منفی باید رد شود", () => {
  assert.throws(
    () => validateShippingMethodInput({ code: "POST", name: "پست", price: -1 }),
    (error) => error.statusCode === 400,
  );
});

test("کد روش ارسال باید فقط شامل حروف بزرگ، عدد و زیرخط باشد", () => {
  assert.throws(
    () => validateShippingMethodInput({ code: "post-pishro", name: "پست", price: 1 }),
    (error) => error.statusCode === 400,
  );
});

test("بازه زمانی نامعتبر باید رد شود", () => {
  assert.throws(
    () => validateShippingMethodInput({ code: "POST", name: "پست", price: 1, minDays: 7, maxDays: 4 }),
    (error) => error.statusCode === 400,
  );
});

test("شناسه روش ارسال باید عدد صحیح مثبت باشد", () => {
  assert.equal(parseShippingMethodId("12"), 12);
  assert.throws(() => parseShippingMethodId(0), (error) => error.statusCode === 400);
});
