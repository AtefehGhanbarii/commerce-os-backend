const { PaymentProvider, PaymentEnvironment } = require("@prisma/client");
const adapters = require("../gateways/gateway.registry");
const { encryptCredentials } = require("./gateway-credentials.service");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

const providerValues = Object.values(PaymentProvider);
const environmentValues = Object.values(PaymentEnvironment);

function normalizeInput(input, { partial = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw createError("اطلاعات درگاه معتبر نیست.");
  }

  const data = {};

  if (!partial || input.code !== undefined) {
    if (typeof input.code !== "string" || !/^[A-Z][A-Z0-9_]{1,39}$/.test(input.code.trim())) {
      throw createError("کد درگاه باید انگلیسی و شامل حروف بزرگ، عدد یا زیرخط باشد.");
    }
    data.code = input.code.trim();
  }

  if (!partial || input.displayName !== undefined) {
    if (typeof input.displayName !== "string" || !input.displayName.trim() || input.displayName.trim().length > 80) {
      throw createError("عنوان درگاه معتبر نیست.");
    }
    data.displayName = input.displayName.trim();
  }

  if (!partial || input.provider !== undefined) {
    if (!providerValues.includes(input.provider)) throw createError("نوع درگاه پشتیبانی نمی‌شود.");
    data.provider = input.provider;
  }

  if (!partial || input.environment !== undefined) {
    if (!environmentValues.includes(input.environment)) throw createError("محیط درگاه معتبر نیست.");
    data.environment = input.environment;
  }

  for (const field of ["isActive", "isDefault"]) {
    if (input[field] !== undefined) {
      if (typeof input[field] !== "boolean") throw createError("وضعیت فعال‌سازی یا پیش‌فرض معتبر نیست.");
      data[field] = input[field];
    }
  }

  if (input.sortOrder !== undefined) {
    if (!Number.isSafeInteger(input.sortOrder) || input.sortOrder < 0) throw createError("ترتیب نمایش معتبر نیست.");
    data.sortOrder = input.sortOrder;
  }

  if (input.credentials !== undefined) {
    if (!input.credentials || typeof input.credentials !== "object" || Array.isArray(input.credentials)) {
      throw createError("اطلاعات محرمانه درگاه معتبر نیست.");
    }
    data.credentials = input.credentials;
  }

  return data;
}

function createPaymentGatewayAdminService({ prisma }) {
  async function list() {
    const configs = await prisma.paymentGatewayConfig.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        code: true,
        displayName: true,
        provider: true,
        environment: true,
        isActive: true,
        isDefault: true,
        sortOrder: true,
        credentialsEncrypted: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return configs.map(({ credentialsEncrypted, ...config }) => ({
      ...config,
      hasCredentials: Boolean(credentialsEncrypted),
      supported: Boolean(adapters[config.provider]),
    }));
  }

  async function create(input) {
    const data = normalizeInput(input);
    const supported = Boolean(adapters[data.provider]);

    if (data.isActive && !supported) {
      throw createError("آداپتور این درگاه هنوز پیاده‌سازی نشده است؛ فعلاً نمی‌توان آن را فعال کرد.");
    }

    if (data.isDefault && !data.isActive) {
      throw createError("درگاه پیش‌فرض باید فعال باشد.");
    }

    let credentialsEncrypted = null;
    if (data.credentials) {
      if (data.provider === "MOCK" && (typeof data.credentials.mockSecret !== "string" || data.credentials.mockSecret.length < 32)) {
        throw createError("کلید آزمایشی باید حداقل ۳۲ کاراکتر باشد.");
      }
      try {
        credentialsEncrypted = encryptCredentials(data.credentials);
      } catch {
        throw createError("کلید رمزنگاری اطلاعات درگاه در سرور تنظیم نشده است.", 503);
      }
    }

    if (data.isActive && data.provider === "MOCK" && !credentialsEncrypted) {
      throw createError("برای فعال‌سازی درگاه آزمایشی، کلید محرمانه الزامی است.");
    }

    return prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.paymentGatewayConfig.updateMany({ data: { isDefault: false } });
      }
      const created = await tx.paymentGatewayConfig.create({
        data: {
          code: data.code,
          displayName: data.displayName,
          provider: data.provider,
          environment: data.environment,
          isActive: data.isActive ?? false,
          isDefault: data.isDefault ?? false,
          sortOrder: data.sortOrder ?? 0,
          credentialsEncrypted,
        },
      });
      const { credentialsEncrypted: _secret, ...safe } = created;
      return { ...safe, hasCredentials: Boolean(credentialsEncrypted), supported };
    });
  }

  async function update(idValue, input) {
    const id = Number(idValue);
    if (!Number.isSafeInteger(id) || id <= 0) throw createError("شناسه درگاه معتبر نیست.");
    const data = normalizeInput(input, { partial: true });
    const current = await prisma.paymentGatewayConfig.findUnique({ where: { id } });
    if (!current) throw createError("درگاه موردنظر پیدا نشد.", 404);

    const provider = data.provider ?? current.provider;
    const isActive = data.isActive ?? current.isActive;
    const isDefault = data.isActive === false ? false : (data.isDefault ?? current.isDefault);

    if (isActive && !adapters[provider]) {
      throw createError("آداپتور این درگاه هنوز پیاده‌سازی نشده است؛ فعلاً نمی‌توان آن را فعال کرد.");
    }
    if (isDefault && !isActive) throw createError("درگاه پیش‌فرض باید فعال باشد.");

    let credentialsEncrypted = current.credentialsEncrypted;
    if (data.credentials) {
      if (provider === "MOCK" && (typeof data.credentials.mockSecret !== "string" || data.credentials.mockSecret.length < 32)) {
        throw createError("کلید آزمایشی باید حداقل ۳۲ کاراکتر باشد.");
      }
      try {
        credentialsEncrypted = encryptCredentials(data.credentials);
      } catch {
        throw createError("کلید رمزنگاری اطلاعات درگاه در سرور تنظیم نشده است.", 503);
      }
    }

    if (isActive && provider === "MOCK" && !credentialsEncrypted) {
      throw createError("برای فعال‌سازی درگاه آزمایشی، کلید محرمانه الزامی است.");
    }

    return prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.paymentGatewayConfig.updateMany({ where: { id: { not: id } }, data: { isDefault: false } });
      }
      const updated = await tx.paymentGatewayConfig.update({
        where: { id },
        data: {
          ...(data.code !== undefined ? { code: data.code } : {}),
          ...(data.displayName !== undefined ? { displayName: data.displayName } : {}),
          ...(data.provider !== undefined ? { provider: data.provider } : {}),
          ...(data.environment !== undefined ? { environment: data.environment } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          ...(data.isDefault !== undefined ? { isDefault: data.isDefault } : {}),
          ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
          ...(data.credentials !== undefined ? { credentialsEncrypted } : {}),
          ...(data.isActive === false ? { isDefault: false } : {}),
        },
      });
      const { credentialsEncrypted: _secret, ...safe } = updated;
      return { ...safe, hasCredentials: Boolean(updated.credentialsEncrypted), supported: Boolean(adapters[updated.provider]) };
    });
  }

  return { list, create, update };
}

module.exports = { createPaymentGatewayAdminService };
