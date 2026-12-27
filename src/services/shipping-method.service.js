const prisma = require("../lib/prisma");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw createError("شناسه روش ارسال معتبر نیست.");
  return id;
}

function validate(data, partial = false) {
  const allowed = ["code", "name", "description", "carrier", "price", "minDays", "maxDays", "isActive", "isDefault", "sortOrder"];
  const result = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(data, key)) result[key] = data[key];
  }
  if (!partial && (!result.code || !result.name)) throw createError("کد و نام روش ارسال الزامی است.");
  if (result.code !== undefined) {
    if (typeof result.code !== "string" || !/^[A-Z0-9_]{2,40}$/.test(result.code.trim())) throw createError("کد روش ارسال معتبر نیست.");
    result.code = result.code.trim().toUpperCase();
  }
  for (const key of ["name", "description", "carrier"]) {
    if (result[key] !== undefined && result[key] !== null) {
      if (typeof result[key] !== "string" || (key === "name" && !result[key].trim())) throw createError(`مقدار ${key} معتبر نیست.`);
      result[key] = result[key].trim();
    }
  }
  for (const key of ["price", "sortOrder", "minDays", "maxDays"]) {
    if (result[key] !== undefined && result[key] !== null) {
      if (!Number.isSafeInteger(result[key]) || result[key] < 0) throw createError(`مقدار ${key} باید عدد صحیح نامنفی باشد.`);
    }
  }
  if (result.price !== undefined && result.price > 1000000000) throw createError("هزینه ارسال بیش از حد مجاز است.");
  if (result.minDays != null && result.maxDays != null && result.maxDays < result.minDays) throw createError("حداکثر زمان ارسال نمی‌تواند کمتر از حداقل باشد.");
  for (const key of ["isActive", "isDefault"]) {
    if (result[key] !== undefined && typeof result[key] !== "boolean") throw createError(`مقدار ${key} باید بولی باشد.`);
  }
  return result;
}

async function getActiveShippingMethods() {
  return prisma.shippingMethod.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { id: true, code: true, name: true, description: true, carrier: true, price: true, minDays: true, maxDays: true, isDefault: true },
  });
}

async function getAdminShippingMethods() {
  return prisma.shippingMethod.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
}

async function createShippingMethod(data) {
  const input = validate(data);
  return prisma.$transaction(async (tx) => {
    if (input.isDefault) await tx.shippingMethod.updateMany({ data: { isDefault: false } });
    return tx.shippingMethod.create({ data: input });
  });
}

async function updateShippingMethod(id, data) {
  const methodId = parseId(id);
  const input = validate(data, true);
  if (!Object.keys(input).length) throw createError("حداقل یک فیلد برای ویرایش ارسال کنید.");
  return prisma.$transaction(async (tx) => {
    const current = await tx.shippingMethod.findUnique({ where: { id: methodId } });
    if (!current) throw createError("روش ارسال پیدا نشد.", 404);
    if (current.isDefault && (input.isActive === false || input.isDefault === false)) throw createError("ابتدا یک روش ارسال دیگر را پیش‌فرض کنید.");
    if (input.isDefault === true && input.isActive === false) throw createError("روش غیرفعال نمی‌تواند پیش‌فرض باشد.");
    if (input.isDefault) await tx.shippingMethod.updateMany({ where: { id: { not: methodId } }, data: { isDefault: false } });
    return tx.shippingMethod.update({ where: { id: methodId }, data: input });
  });
}

async function deactivateShippingMethod(id) {
  const methodId = parseId(id);
  const current = await prisma.shippingMethod.findUnique({ where: { id: methodId } });
  if (!current) throw createError("روش ارسال پیدا نشد.", 404);
  if (current.isDefault) throw createError("ابتدا یک روش ارسال دیگر را پیش‌فرض کنید.");
  return prisma.shippingMethod.update({ where: { id: methodId }, data: { isActive: false } });
}

module.exports = { getActiveShippingMethods, getAdminShippingMethods, createShippingMethod, updateShippingMethod, deactivateShippingMethod, validateShippingMethodInput: validate, parseShippingMethodId: parseId };
