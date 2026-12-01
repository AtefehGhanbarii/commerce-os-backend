const prisma = require("../lib/prisma");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parseAddressId(id) {
  const parsedId = Number(id);

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    throw createError("شناسه آدرس معتبر نیست.");
  }

  return parsedId;
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : value;
}

function normalizePhone(phone) {
  const normalized = phone.replace(/[\s-]/g, "");

  if (!/^(\+98|0098|0)?9\d{9}$/.test(normalized)) {
    throw createError("شماره موبایل معتبر نیست.");
  }

  if (normalized.startsWith("+98")) {
    return `0${normalized.slice(3)}`;
  }

  if (normalized.startsWith("0098")) {
    return `0${normalized.slice(4)}`;
  }

  if (normalized.startsWith("9")) {
    return `0${normalized}`;
  }

  return normalized;
}

function validatePostalCode(postalCode) {
  if (!/^[1-9]\d{9}$/.test(postalCode)) {
    throw createError("کد پستی باید یک عدد ۱۰ رقمی معتبر باشد.");
  }
}

function validateAddressData(data, isUpdate = false) {
  const allowedFields = [
    "title",
    "recipientName",
    "phone",
    "province",
    "city",
    "postalCode",
    "address",
    "plaque",
    "unit",
    "isDefault",
  ];

  const cleanedData = {};

  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(data, field)) {
      cleanedData[field] = data[field];
    }
  }

  const requiredFields = [
    "title",
    "recipientName",
    "phone",
    "province",
    "city",
    "postalCode",
    "address",
  ];

  if (!isUpdate) {
    for (const field of requiredFields) {
      if (
        typeof cleanedData[field] !== "string" ||
        !cleanedData[field].trim()
      ) {
        throw createError(`فیلد ${field} الزامی است.`);
      }
    }
  } else {
    for (const field of requiredFields) {
      if (
        Object.prototype.hasOwnProperty.call(cleanedData, field) &&
        (typeof cleanedData[field] !== "string" || !cleanedData[field].trim())
      ) {
        throw createError(`فیلد ${field} نمی‌تواند خالی باشد.`);
      }
    }

    if (Object.keys(cleanedData).length === 0) {
      throw createError("حداقل یک فیلد برای ویرایش ارسال کنید.");
    }
  }

  const textFields = [
    "title",
    "recipientName",
    "province",
    "city",
    "postalCode",
    "address",
    "plaque",
    "unit",
  ];

  for (const field of textFields) {
    if (Object.prototype.hasOwnProperty.call(cleanedData, field)) {
      if (typeof cleanedData[field] !== "string") {
        throw createError(`مقدار ${field} باید متن باشد.`);
      }

      cleanedData[field] = normalizeText(cleanedData[field]);
    }
  }

  if (cleanedData.phone !== undefined) {
    if (typeof cleanedData.phone !== "string") {
      throw createError("شماره موبایل معتبر نیست.");
    }

    cleanedData.phone = normalizePhone(cleanedData.phone);
  }

  if (cleanedData.postalCode !== undefined) {
    validatePostalCode(cleanedData.postalCode);
  }

  if (
    cleanedData.isDefault !== undefined &&
    typeof cleanedData.isDefault !== "boolean"
  ) {
    throw createError("مقدار isDefault باید true یا false باشد.");
  }

  return cleanedData;
}

// ============================================
// GET ALL USER ADDRESSES
// ============================================

async function getAddresses(userId) {
  return prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
}

// ============================================
// GET SINGLE ADDRESS
// ============================================

async function getAddressById(addressId, userId) {
  const id = parseAddressId(addressId);

  const address = await prisma.address.findFirst({
    where: {
      id,
      userId,
    },
  });

  if (!address) {
    throw createError("آدرس موردنظر پیدا نشد.", 404);
  }

  return address;
}

// ============================================
// CREATE ADDRESS
// ============================================

async function createAddress(userId, data) {
  const validatedData = validateAddressData(data);

  return prisma.$transaction(async (tx) => {
    const addressCount = await tx.address.count({
      where: { userId },
    });

    const shouldBeDefault =
      addressCount === 0 || validatedData.isDefault === true;

    if (shouldBeDefault) {
      await tx.address.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: {
        ...validatedData,
        isDefault: shouldBeDefault,
        userId,
      },
    });
  });
}

// ============================================
// UPDATE ADDRESS
// ============================================

async function updateAddress(addressId, userId, data) {
  const id = parseAddressId(addressId);
  const validatedData = validateAddressData(data, true);

  return prisma.$transaction(async (tx) => {
    const existingAddress = await tx.address.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!existingAddress) {
      throw createError("آدرس موردنظر پیدا نشد.", 404);
    }

    if (existingAddress.isDefault && validatedData.isDefault === false) {
      throw createError(
        "برای تغییر آدرس پیش‌فرض، آدرس دیگری را به‌عنوان پیش‌فرض انتخاب کنید.",
      );
    }

    if (validatedData.isDefault === true) {
      await tx.address.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }

    return tx.address.update({
      where: { id },
      data: validatedData,
    });
  });
}

// ============================================
// SET DEFAULT ADDRESS
// ============================================

async function setDefaultAddress(addressId, userId) {
  const id = parseAddressId(addressId);

  return prisma.$transaction(async (tx) => {
    const address = await tx.address.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!address) {
      throw createError("آدرس موردنظر پیدا نشد.", 404);
    }

    await tx.address.updateMany({
      where: { userId },
      data: { isDefault: false },
    });

    return tx.address.update({
      where: { id },
      data: { isDefault: true },
    });
  });
}

// ============================================
// DELETE ADDRESS
// ============================================

async function deleteAddress(addressId, userId) {
  const id = parseAddressId(addressId);

  return prisma.$transaction(async (tx) => {
    const address = await tx.address.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!address) {
      throw createError("آدرس موردنظر پیدا نشد.", 404);
    }

    await tx.address.delete({
      where: { id },
    });

    let newDefaultAddress = null;

    if (address.isDefault) {
      newDefaultAddress = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
      });

      if (newDefaultAddress) {
        newDefaultAddress = await tx.address.update({
          where: { id: newDefaultAddress.id },
          data: { isDefault: true },
        });
      }
    }

    return {
      deletedAddressId: id,
      newDefaultAddress,
    };
  });
}

module.exports = {
  getAddresses,
  getAddressById,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
};
