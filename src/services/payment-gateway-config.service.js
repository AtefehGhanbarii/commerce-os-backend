const prisma = require("../lib/prisma");
const adapters = require("../gateways/gateway.registry");
const { encryptCredentials } = require("./gateway-credentials.service");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateGatewayInput(data, { partial = false, adaptersRegistry = adapters } = {}) {
  if (!isPlainObject(data)) throw createError("اطلاعات درگاه معتبر نیست.");

  const result = {};
  const allowed = ["code", "displayName", "provider", "environment", "isActive", "isDefault", "settings", "sortOrder", "credentials"];
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(data, key)) result[key] = data[key];
  }

  if (!partial && (!result.code || !result.displayName || !result.provider)) {
    throw createError("کد، نام نمایشی و نوع درگاه الزامی است.");
  }

  if (result.code !== undefined) {
    if (typeof result.code !== "string" || !/^[a-z0-9][a-z0-9-]{1,39}$/i.test(result.code.trim())) {
      throw createError("کد درگاه باید شامل حروف انگلیسی، عدد و خط تیره باشد.");
    }
    result.code = result.code.trim().toLowerCase();
  }

  if (result.displayName !== undefined) {
    if (typeof result.displayName !== "string" || !result.displayName.trim() || result.displayName.trim().length > 100) {
      throw createError("نام نمایشی درگاه معتبر نیست.");
    }
    result.displayName = result.displayName.trim();
  }

  if (result.provider !== undefined) {
    if (typeof result.provider !== "string" || !Object.prototype.hasOwnProperty.call(adaptersRegistry, result.provider)) {
      throw createError("این نوع درگاه هنوز در سیستم پیاده‌سازی نشده است.");
    }
  }

  if (result.environment !== undefined && !["SANDBOX", "PRODUCTION"].includes(result.environment)) {
    throw createError("محیط درگاه معتبر نیست.");
  }

  for (const key of ["isActive", "isDefault"]) {
    if (result[key] !== undefined && typeof result[key] !== "boolean") {
      throw createError(`مقدار ${key} باید بولی باشد.`);
    }
  }

  if (result.isDefault === true && result.isActive === false) {
    throw createError("درگاه غیرفعال نمی‌تواند پیش‌فرض باشد.");
  }

  if (result.sortOrder !== undefined && (!Number.isSafeInteger(result.sortOrder) || result.sortOrder < 0)) {
    throw createError("ترتیب نمایش باید عدد صحیح نامنفی باشد.");
  }

  if (result.settings !== undefined && !isPlainObject(result.settings)) {
    throw createError("تنظیمات غیرمحرمانه درگاه باید یک شیء معتبر باشد.");
  }

  if (result.credentials !== undefined && !isPlainObject(result.credentials)) {
    throw createError("اطلاعات محرمانه درگاه معتبر نیست.");
  }

  return result;
}

function validateAdapterConfiguration({ provider, environment, credentials }, adaptersRegistry = adapters) {
  const Adapter = adaptersRegistry[provider];
  if (!Adapter) throw createError("این نوع درگاه در سیستم ثبت نشده است.");
  try {
    // Constructor validation is intentionally used before persisting credentials.
    new Adapter({
      config: { provider, environment, settings: {} },
      credentials,
    });
  } catch (error) {
    throw createError(error.message || "تنظیمات درگاه معتبر نیست.");
  }
}

function createPaymentGatewayConfigService({
  database = prisma,
  adaptersRegistry = adapters,
  encrypt = encryptCredentials,
} = {}) {
  async function getAll() {
    const configs = await database.paymentGatewayConfig.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        code: true,
        displayName: true,
        provider: true,
        environment: true,
        isActive: true,
        isDefault: true,
        credentialsEncrypted: true,
        settings: true,
        sortOrder: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return configs.map(({ credentialsEncrypted, ...config }) => ({
      ...config,
      hasCredentials: Boolean(credentialsEncrypted),
    }));
  }

  async function create(data) {
    const input = validateGatewayInput(data, { adaptersRegistry });
    if (!input.credentials) throw createError("اطلاعات محرمانه درگاه الزامی است.");
    const environment = input.environment || "SANDBOX";
    const isActive = input.isActive ?? false;
    const isDefault = input.isDefault ?? false;
    if (isDefault && !isActive) {
      throw createError("برای پیش‌فرض کردن درگاه، ابتدا آن را فعال کنید.");
    }
    validateAdapterConfiguration({
      provider: input.provider,
      environment,
      credentials: input.credentials,
    }, adaptersRegistry);

    const credentialsEncrypted = encrypt(input.credentials);
    const { credentials, ...configData } = input;

    try {
      return await database.$transaction(async (tx) => {
        if (configData.isDefault) {
          await tx.paymentGatewayConfig.updateMany({ data: { isDefault: false } });
        }
        const created = await tx.paymentGatewayConfig.create({
          data: {
            ...configData,
            environment,
            isActive,
            isDefault,
            settings: configData.settings ?? {},
            sortOrder: configData.sortOrder ?? 0,
            credentialsEncrypted,
          },
        });
        const { credentialsEncrypted: secret, ...safeConfig } = created;
        return { ...safeConfig, hasCredentials: Boolean(secret) };
      });
    } catch (error) {
      if (error.code === "P2002") throw createError("کد این درگاه قبلاً ثبت شده است.", 409);
      throw error;
    }
  }

  async function update(id, data) {
    const gatewayId = Number(id);
    if (!Number.isSafeInteger(gatewayId) || gatewayId <= 0) throw createError("شناسه درگاه معتبر نیست.");
    const input = validateGatewayInput(data, { partial: true, adaptersRegistry });
    if (!Object.keys(input).length) throw createError("حداقل یک فیلد برای ویرایش ارسال کنید.");

    return database.$transaction(async (tx) => {
      const current = await tx.paymentGatewayConfig.findUnique({ where: { id: gatewayId } });
      if (!current) throw createError("درگاه پرداخت پیدا نشد.", 404);

      const provider = input.provider ?? current.provider;
      const environment = input.environment ?? current.environment;
      let credentialsEncrypted;

      if (input.credentials !== undefined) {
        validateAdapterConfiguration({
          provider,
          environment,
          credentials: input.credentials,
        }, adaptersRegistry);
        credentialsEncrypted = encrypt(input.credentials);
      } else if (
        (input.provider !== undefined && input.provider !== current.provider) ||
        (input.environment !== undefined && input.environment !== current.environment)
      ) {
        throw createError("برای تغییر نوع یا محیط درگاه، اطلاعات محرمانه جدید را نیز ارسال کنید.");
      }

      if (current.isDefault && input.isDefault === false) {
        throw createError("برای تغییر درگاه پیش‌فرض، ابتدا درگاه دیگری را پیش‌فرض کنید.");
      }
      if (current.isDefault && input.isActive === false) {
        throw createError("ابتدا درگاه دیگری را پیش‌فرض کنید.");
      }
      if (input.isDefault === true && (input.isActive === false || (!current.isActive && input.isActive !== true))) {
        throw createError("برای پیش‌فرض کردن درگاه، ابتدا آن را فعال کنید.");
      }

      if (input.isDefault === true) {
        await tx.paymentGatewayConfig.updateMany({
          where: { id: { not: gatewayId } },
          data: { isDefault: false },
        });
      }

      const { credentials, ...dataToUpdate } = input;
      const updated = await tx.paymentGatewayConfig.update({
        where: { id: gatewayId },
        data: {
          ...dataToUpdate,
          ...(credentialsEncrypted ? { credentialsEncrypted } : {}),
        },
      });
      const { credentialsEncrypted: secret, ...safeConfig } = updated;
      return { ...safeConfig, hasCredentials: Boolean(secret) };
    });
  }

  return { getAll, create, update };
}

module.exports = {
  createPaymentGatewayConfigService,
  validateGatewayInput,
};
