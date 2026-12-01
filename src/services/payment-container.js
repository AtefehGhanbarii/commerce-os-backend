const prisma = require("../lib/prisma");

const { createGatewayFactory } = require("../gateways/gateway.factory");

const adapters = require("../gateways/gateway.registry");

const { decryptCredentials } = require("./gateway-credentials.service");

const { createPaymentService } = require("./payment.service");

const gatewayFactory = createGatewayFactory({
  prisma,
  adapters,
  resolveCredentials: decryptCredentials,
});

module.exports = createPaymentService({
  prisma,
  gatewayFactory,
});
