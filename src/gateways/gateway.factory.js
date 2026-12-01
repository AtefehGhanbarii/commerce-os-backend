function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validateGatewayAdapter(adapter, provider) {
  if (!adapter) {
    throw createError(`No adapter registered for provider: ${provider}`, 500);
  }

  if (typeof adapter.createPayment !== "function") {
    throw createError(
      `Gateway ${provider} must implement createPayment().`,
      500,
    );
  }

  if (typeof adapter.verifyPayment !== "function") {
    throw createError(
      `Gateway ${provider} must implement verifyPayment().`,
      500,
    );
  }

  return adapter;
}

function createGatewayFactory({ prisma, adapters, resolveCredentials }) {
  if (!prisma) {
    throw new Error("Prisma client is required.");
  }

  if (!adapters || typeof adapters !== "object") {
    throw new Error("Gateway adapters registry is required.");
  }

  if (typeof resolveCredentials !== "function") {
    throw new Error("resolveCredentials function is required.");
  }

  async function buildGateway(config) {
    if (!config) {
      throw createError("Gateway configuration not found.", 404);
    }

    if (!config.isActive) {
      throw createError("This payment gateway is inactive.", 400);
    }

    const AdapterClass = adapters[config.provider];

    if (!AdapterClass) {
      throw createError(
        `No adapter registered for provider: ${config.provider}`,
        500,
      );
    }

    // Resolve encrypted credentials through the credential service.
    const credentials = await resolveCredentials(
      config.credentialsEncrypted,
      config,
    );

    const adapter = new AdapterClass({
      config: {
        id: config.id,
        code: config.code,
        displayName: config.displayName,
        provider: config.provider,
        environment: config.environment,
        settings: config.settings,
      },
      credentials,
    });

    return validateGatewayAdapter(adapter, config.provider);
  }

  async function getGatewayById(gatewayConfigId) {
    const id = Number(gatewayConfigId);

    if (!Number.isInteger(id) || id <= 0) {
      throw createError("Invalid gateway configuration ID.");
    }

    const config = await prisma.paymentGatewayConfig.findUnique({
      where: { id },
    });

    return buildGateway(config);
  }

  async function getDefaultGateway() {
    const configs = await prisma.paymentGatewayConfig.findMany({
      where: {
        isActive: true,
        isDefault: true,
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      take: 2,
    });

    if (configs.length === 0) {
      throw createError("No default payment gateway is configured.", 503);
    }

    if (configs.length > 1) {
      throw createError(
        "Multiple default payment gateways are configured.",
        500,
      );
    }

    return buildGateway(configs[0]);
  }

  async function getActiveGateways() {
    return prisma.paymentGatewayConfig.findMany({
      where: {
        isActive: true,
      },
      select: {
        id: true,
        code: true,
        displayName: true,
        provider: true,
        environment: true,
        isDefault: true,
        sortOrder: true,
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
  }

  return {
    getGatewayById,
    getDefaultGateway,
    getActiveGateways,
  };
}

module.exports = {
  createGatewayFactory,
};
