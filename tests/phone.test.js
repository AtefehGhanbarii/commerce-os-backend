const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeIranianPhone } = require("../src/utils/phone");

test("شماره موبایل ایرانی را به قالب استاندارد تبدیل می‌کند", () => {
  assert.equal(normalizeIranianPhone("09123456789"), "+989123456789");
  assert.equal(normalizeIranianPhone("989123456789"), "+989123456789");
  assert.equal(normalizeIranianPhone("+989123456789"), "+989123456789");
});

test("ارقام فارسی و عربی را به ارقام لاتین تبدیل می‌کند", () => {
  assert.equal(normalizeIranianPhone("۰۹۱۲۳۴۵۶۷۸۹"), "+989123456789");
  assert.equal(normalizeIranianPhone("٠٩١٢٣٤٥٦٧٨٩"), "+989123456789");
});

test("شماره نامعتبر را نمی‌پذیرد", () => {
  assert.equal(normalizeIranianPhone("0912345"), null);
  assert.equal(normalizeIranianPhone("02112345678"), null);
  assert.equal(normalizeIranianPhone("not-a-phone"), null);
  assert.equal(normalizeIranianPhone(null), null);
});
