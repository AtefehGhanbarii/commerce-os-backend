function normalizeIranianPhone(value) {
  if (typeof value !== "string") return null;

  let phone = value.replace(/[\\s\\-()]/g, "").replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

  if (/^09\\d{9}$/.test(phone)) phone = `+98${phone.slice(1)}`;
  else if (/^989\\d{9}$/.test(phone)) phone = `+${phone}`;
  else if (/^\\+989\\d{9}$/.test(phone)) { /* already normalized */ }
  else return null;

  return phone;
}

module.exports = { normalizeIranianPhone };
