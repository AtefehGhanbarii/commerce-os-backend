const MockGateway = require("./mock/mock.gateway");
const ZarinpalGateway = require("./zarinpal/zarinpal.gateway");

const adapters = {
  MOCK: MockGateway,
  ZARINPAL: ZarinpalGateway,
};

module.exports = adapters;
